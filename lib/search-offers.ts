import { formatPrice } from "@shared/currency";
import {
  budgetCurrencyPattern,
  budgetUnit,
  parseBudgetRange,
} from "@shared/budget";
import { getDistributorById } from "@shared/distributors";
import {
  storePriceRange,
  type SearchOffer,
  type StoreOptions,
  type WebLink,
} from "../shared/web-discovery";
import { convertPrice } from "./currency";
import {
  deliveryInfo,
  parcelKey,
  parseAmount,
  pricedRoutes,
} from "./delivery-routes";
import { resolveDestination, landedCostOptions } from "./destination";
import type { AppSettings, DistributorListing, Product } from "./types";
import type { LandedCost } from "./shipping-cost";
import { storeSource } from "../shared/store-search";
import { COUNTRIES, getCountry } from "@shared/countries";
import { PRICE_SNAPSHOT_TTL_MS, isPlausiblePrice } from "../shared/const";

export type ComparisonSettings = Partial<AppSettings> & {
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
  const range = parseBudgetRange(budget);
  if (range) {
    if (!range.currency || total === null || !Number.isFinite(total))
      return unknown;
    const converted =
      currency.toUpperCase() === range.currency
        ? total
        : convertPrice(total, currency, range.currency);
    if (converted === null) return unknown;
    return converted < range.min
      ? "Below budget range"
      : converted > range.max
        ? "Over budget"
        : "Within budget";
  }
  const match = budget
    .toLowerCase()
    .match(
      new RegExp(
        `^(under|below|less than|no more than|up to|max(?:imum)?(?: price)?|within|budget(?: of)?)\\s+(${budgetCurrencyPattern})?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d+)?)\\s*(${budgetCurrencyPattern})?$`,
      ),
    );
  if (!match || total === null || !Number.isFinite(total)) return unknown;
  const [, op, prefix, amount, suffix] = match;
  const from = budgetUnit(prefix);
  const to = budgetUnit(suffix);
  const resolved = from || to;
  if (!resolved || (from && to && from !== to)) return unknown;
  const converted =
    currency.toUpperCase() === resolved
      ? total
      : convertPrice(total, currency, resolved);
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

function routeBreakdown(route: LandedCost, currency: string) {
  const forwarding = route.via
    ? (route.flatFee ?? 0) + (route.parcelFee ?? 0)
    : 0;
  const sellerShipping = Math.max(0, route.shipping - forwarding);
  const tax = route.storeTax + route.importEstimate;
  return [
    sellerShipping === 0
      ? "Free shipping"
      : `Shipping ${formatPrice(sellerShipping, currency)}`,
    forwarding > 0 ? `Forwarding ${formatPrice(forwarding, currency)}` : "",
    tax > 0
      ? `Tax/duty ${formatPrice(tax, currency)}${route.importEstimate > 0 ? " (import estimate)" : ""}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export type StoreShippingState = "free" | "quoted" | "estimated" | "unknown";

export function storeVariantWeightKg(
  options: StoreOptions | null | undefined,
  variantId?: string,
) {
  if (!options) return;
  if (variantId) return options.variants.find((row) => row.id === variantId)?.weightKg;
  const weights = options.variants
    .map((row) => row.weightKg)
    .filter((weight): weight is number => !!weight && weight > 0);
  if (!weights.length) return;
  const first = weights[0]!;
  return weights.every((weight) => weight === first) ? first : undefined;
}

export function formatWeightKg(weightKg: number) {
  return String(Number(weightKg.toFixed(3)));
}

export function storeSummary(
  store: NonNullable<WebLink["store"]>,
  budget: string,
  deliveryRequested = false,
  home?: ComparisonSettings | null,
) {
  const { available } = store;
  const priceRange = storePriceRange(store);
  const currency = priceRange?.currency ?? "USD";
  const range = priceRange && priceRange.max !== priceRange.min;
  const price = priceRange
    ? `${formatPrice(priceRange.min, currency)}${range ? ` – ${formatPrice(priceRange.max, currency)}` : ""} ${currency}`
    : "Check price at store";
  const minimum = budgetLabel(budget, priceRange?.min ?? null, currency);
  const maximum = budgetLabel(budget, priceRange?.max ?? null, currency);
  let status = !budget
    ? ""
    : parseBudgetRange(budget)
      ? maximum === "Over budget" || maximum === "Below budget range"
        ? maximum
        : !deliveryRequested &&
            minimum === "Within budget" &&
            maximum === "Within budget"
          ? "Within budget before shipping"
          : "Budget unconfirmed"
      : minimum === "Over budget"
        ? minimum
        : !deliveryRequested && maximum === "Within budget"
          ? "Within budget before shipping"
          : "Budget unconfirmed";
  let deliveryDetail = "Shipping unknown";
  let shippingState: StoreShippingState = "unknown";
  let deliveredTotal: number | null = null;
  const source = store.trackingKey ? storeSource(store.trackingKey) : undefined;
  const destination = home
    ? resolveDestination(
        home.shipToCountry,
        home.displayCurrency || "USD",
        home,
      )
    : null;
  if (destination && source && store.trackingKey && priceRange) {
    const listing: DistributorListing = {
      distributorId: source.distributorId,
      productId: store.trackingKey,
      price: priceRange.min,
      currency: priceRange.currency,
      stockStatus: !available
        ? "out_of_stock"
        : priceRange.min === priceRange.max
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
      const forwarding = route.via
        ? (route.flatFee ?? 0) + (route.parcelFee ?? 0)
        : 0;
      const sellerShipping = Math.max(0, route.shipping - forwarding);
      const quoteKey = `${source.distributorId}:${destination.countryCode}`;
      const quote = parseAmount(
        destination.parcelEstimates?.[parcelKey(destination, store.trackingKey)]
          ?.sellerQuotes?.[quoteKey] ?? "",
      );
      shippingState =
        sellerShipping === 0 ? "free" : quote !== null ? "quoted" : "estimated";
      deliveredTotal = route.total;
      deliveryDetail = [
        `Est. ${formatPrice(route.total, destination.currency)} ${destination.currency} to ${destination.countryCode}${route.via ? ` via ${route.via}` : " direct"}`,
        routeBreakdown(route, destination.currency),
      ]
        .filter(Boolean)
        .join(" · ");
      if (budget)
        status = budgetLabel(budget, route.total, destination.currency);
    }
  }
  const shippingLabel =
    shippingState === "free"
      ? `Free seller shipping${destination ? ` to ${destination.countryCode}` : ""}`
      : shippingState === "quoted"
        ? `Seller shipping quoted${destination ? ` to ${destination.countryCode}` : ""}`
        : shippingState === "estimated"
          ? `Estimated shipping${destination ? ` to ${destination.countryCode}` : ""}`
          : "Shipping unknown";
  const detail = [
    available ? "Listed as available" : "Sold out",
    deliveryDetail,
    status,
  ]
    .filter(Boolean)
    .join(" · ");
  return { price, detail, shippingState, shippingLabel, total: deliveredTotal };
}

export function storeQuoteTarget(
  store: NonNullable<WebLink["store"]>,
  home?: ComparisonSettings | null,
) {
  const source = store.trackingKey ? storeSource(store.trackingKey) : undefined;
  const destination = home
    ? resolveDestination(
        home.shipToCountry,
        home.displayCurrency || "USD",
        home,
      )
    : null;
  if (!source || !destination || !store.trackingKey) return null;
  const key = parcelKey(destination, store.trackingKey);
  const quoteKey = `${source.distributorId}:${destination.countryCode}`;
  return {
    productId: store.trackingKey,
    distributorId: source.distributorId,
    countryCode: destination.countryCode,
    currency: destination.currency,
    quote: destination.parcelEstimates?.[key]?.sellerQuotes?.[quoteKey] ?? "",
  };
}

export function savedRetailLabel(
  product: Product,
  settings?: Partial<AppSettings> | null,
  displayCurrency?: string,
) {
  const kind = product.retailVariant ? "Exact variant" : "Starting price";
  if (!product.id.startsWith("retail-") || !product.retailVariant)
    return `${kind} · Shipping unknown`;
  const listing = (product.listings ?? []).find(
    (entry) =>
      entry.productId === product.id && entry.distributorId.startsWith("retail-"),
  );
  if (!listing || !settings?.shipToCountry)
    return `${kind} · Shipping unknown`;
  const home = resolveDestination(
    settings.shipToCountry,
    displayCurrency || settings.displayCurrency || "USD",
    settings,
  );
  if (!home) return `${kind} · Shipping unknown`;
  const route = pricedRoutes(
    listing,
    home,
    landedCostOptions(
      settings.taxExempt,
      settings.includeImportEstimate,
      product.category,
    ),
    product.id,
  )[0];
  if (!route) return `${kind} · Shipping unknown`;
  const via = route.via ? ` via ${route.via}` : "";
  const imports = route.importEstimate > 0 ? " · incl. imports" : "";
  return `${kind} · Est. ${formatPrice(route.total, home.currency)} delivered to ${home.countryCode}${via}${imports}`;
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
          ? [
              `Est. ${formatPrice(route.total, currency)} ${currency} to ${home.countryCode}${route.via ? ` via ${route.via}` : " direct"}`,
              routeBreakdown(route, currency),
            ]
              .filter(Boolean)
              .join(" · ")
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
