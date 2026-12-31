import { formatPrice } from "@shared/currency";
import { getDistributorById } from "@shared/distributors";
import type { SearchOffer, WebLink } from "../shared/web-discovery";
import { convertPrice } from "./currency";
import { deliveryInfo, pricedRoutes } from "./delivery-routes";
import { resolveDestination, landedCostOptions } from "./destination";
import type { AppSettings, DistributorListing } from "./types";
import { storeSource } from "../shared/store-search";
import { COUNTRIES, getCountry } from "@shared/countries";
import { PRICE_SNAPSHOT_TTL_MS, isPlausiblePrice } from "../shared/const";

type ComparisonSettings = Partial<AppSettings> & {
  requestedVia?: string;
  viaCode?: string;
};

export function comparisonSettings(
  settings: Partial<AppSettings>,
  delivery: string,
): ComparisonSettings {
  const code = settings.shipToCountry;
  const [destination, via] = delivery.split(/\s+via\s+/i, 2);
  const target = destination
    .replace(/^(?:shipped|ship|deliver|delivered|shipping) to /i, "")
    .trim()
    .toLowerCase();
  if (
    !delivery ||
    target === "delivered" ||
    target === "forwarded" ||
    (code &&
      [code.toLowerCase(), getCountry(code)?.name.toLowerCase()].includes(
        target,
      ))
  ) {
    if (!via) return settings;
    const viaCode = COUNTRIES.find((c) =>
      [c.code, c.name].some(
        (name) => name.toLowerCase() === via.trim().toLowerCase(),
      ),
    )?.code;
    return { ...settings, requestedVia: via.trim(), viaCode };
  }
  return { ...settings, shipToCountry: undefined };
}
export function budgetLabel(
  budget: string,
  total: number | null,
  currency: string,
) {
  if (!budget) return "";
  const unknown = "Budget unconfirmed";
  const match = budget
    .toLowerCase()
    .match(
      /^(under|below|less than|no more than|up to|max(?:imum)?(?: price)?|within|budget(?: of)?)\s+(usd|thb|gbp|eur|฿|£|€|\$)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(usd|thb|gbp|eur|baht|dollars)?$/,
    );
  if (!match || total === null || !Number.isFinite(total)) return unknown;
  const [, op, prefix, amount, suffix] = match;
  const aliases: Record<string, string> = {
    "£": "GBP",
    "€": "EUR",
    "฿": "THB",
    baht: "THB",
    dollars: "",
    $: "",
  };
  const unit = (s: string) => aliases[s] ?? s?.toUpperCase();
  const to = unit(prefix) || unit(suffix);
  if (!to || (prefix && suffix && unit(prefix) !== unit(suffix)))
    return unknown;
  const converted = convertPrice(total, currency, to);
  if (converted === null) return unknown;
  const limit = Number(amount.replaceAll(",", ""));
  const inclusive =
    op === "up to" ||
    op.startsWith("max") ||
    op === "no more than" ||
    op === "within" ||
    op.startsWith("budget");
  return (inclusive ? converted <= limit : converted < limit)
    ? "Within budget"
    : "Over budget";
}

export function storeSummary(
  store: NonNullable<WebLink["store"]>,
  budget: string,
  deliveryRequested = false,
  home?: ComparisonSettings | null,
) {
  const { usd, available } = store;
  const range = usd && usd.max !== usd.min;
  const price = usd
    ? `${formatPrice(usd.min, "USD")}${range ? ` – ${formatPrice(usd.max, "USD")}` : ""} USD`
    : "Check price at store";
  const minimum = budgetLabel(budget, usd?.min ?? null, "USD");
  const maximum = budgetLabel(budget, usd?.max ?? null, "USD");
  let status = !budget
    ? ""
    : minimum === "Over budget"
      ? minimum
      : !deliveryRequested && maximum === "Within budget"
        ? "Within budget before shipping"
        : "Budget unconfirmed";
  let deliveryDetail = "Shipping unknown";
  const source = store.trackingKey ? storeSource(store.trackingKey) : undefined;
  const destination = home
    ? resolveDestination(
        home.shipToCountry,
        home.displayCurrency || "USD",
        home,
      )
    : null;
  if (destination && source && store.trackingKey && usd) {
    const listing: DistributorListing = {
      distributorId: source.distributorId,
      productId: store.trackingKey,
      price: usd.min,
      currency: "USD",
      stockStatus: !available
        ? "out_of_stock"
        : usd.min === usd.max
          ? "in_stock"
          : "unknown",
      url: "",
      lastChecked: new Date(store.fetchedAt ?? Date.now()).toISOString(),
      priceHistory: [],
    };
    const route = pricedRoutes(
      listing,
      destination,
      landedCostOptions(
        home?.taxExempt,
        home?.includeImportEstimate,
        source.category,
      ),
    ).find(
      (entry) =>
        !home?.requestedVia ||
        (!!home.viaCode && entry.via === home.viaCode),
    );
    if (route) {
      deliveryDetail = [
        `Est. ${formatPrice(route.total, destination.currency)} ${destination.currency} to ${destination.countryCode}${route.via ? ` via ${route.via}` : " direct"}`,
        route.shipping === 0
          ? "Free shipping"
          : `Shipping ${formatPrice(route.shipping, destination.currency)}`,
        route.importEstimate > 0 ? "Includes import estimate" : "",
      ]
        .filter(Boolean)
        .join(" · ");
      if (budget)
        status = budgetLabel(budget, route.total, destination.currency);
    }
  }
  const detail = [
    available ? "Listed as available" : "Sold out",
    deliveryDetail,
    status,
  ]
    .filter(Boolean)
    .join(" · ");
  return { price, detail };
}

export function webPrice({ listed }: WebLink) {
  return listed
    ? `Web listing: ${formatPrice(listed.price, listed.currency)} ${listed.currency} · Unverified`
    : "";
}

export function currentSearchOffer(offer: SearchOffer, now: number) {
  return (
    offer.stockStatus === "in_stock" &&
    isPlausiblePrice(offer.price) &&
    offer.fetchedAt <= now &&
    now - offer.fetchedAt < PRICE_SNAPSHOT_TTL_MS
  );
}
export function compareSearchOffers(
  offers: SearchOffer[],
  settings: ComparisonSettings,
  now = Date.now(),
) {
  const currency = settings.displayCurrency || "USD";
  const home = resolveDestination(settings.shipToCountry, currency, settings);
  return offers
    .filter((offer) => currentSearchOffer(offer, now))
    .map((offer) => {
      const seller = getDistributorById(offer.distributorId);
      const checked = new Date(offer.fetchedAt);
      const item = convertPrice(offer.price, offer.currency, currency);
      const route = home
        ? pricedRoutes(
            { ...offer, lastChecked: checked.toISOString(), priceHistory: [] },
            home,
            landedCostOptions(
              settings.taxExempt,
              settings.includeImportEstimate,
              offer.category,
            ),
          ).find(
            (r) =>
              !settings.requestedVia ||
              (!!settings.viaCode && r.via === settings.viaCode),
          )
        : undefined;
      const title = `${seller?.name ?? offer.distributorId} · ${formatPrice(offer.price, offer.currency)} ${offer.currency}`;
      const detail =
        route && home
          ? `Est. ${formatPrice(route.total, currency)} ${currency} to ${home.countryCode}${route.via ? ` via ${route.via}` : " direct"} · ${route.shipping === 0 ? "Free shipping" : `Shipping ${formatPrice(route.shipping, currency)}`}`
          : home
            ? settings.requestedVia
              ? `No delivery estimate to ${home.countryCode} via ${settings.requestedVia}. Check forwarding and shipping quotes.`
              : `No delivery estimate to ${home.countryCode} · ${deliveryInfo(seller, home, offer.productId).label}`
            : item !== null && currency !== offer.currency
              ? `≈ ${formatPrice(item, currency)} ${currency} before shipping`
              : "Before shipping";
      return {
        title,
        distributorId: offer.distributorId,
        detail,
        url: offer.url,
        source: `${offer.modelNumber} · In stock when checked ${checked.toLocaleString()}`,
        total: route?.total ?? Infinity,
        item: item ?? Infinity,
      };
    })
    .sort((a, b) => a.total - b.total || a.item - b.item);
}
