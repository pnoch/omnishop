import { formatPrice } from "@shared/currency";
import { getDistributorById } from "@shared/distributors";
import type { SearchOffer, WebLink } from "../shared/web-discovery";
import { convertPrice } from "./currency";
import { deliveryInfo, pricedRoutes } from "./delivery-routes";
import { resolveDestination, landedCostOptions } from "./destination";
import type { AppSettings } from "./types";
import { getCountry } from "@shared/countries";

export function comparisonSettings(
  settings: Partial<AppSettings>,
  delivery: string,
) {
  const code = settings.shipToCountry;
  const target = delivery
    .replace(/^(?:shipped|ship|deliver|delivered|shipping) to /i, "")
    .trim()
    .toLowerCase();
  if (
    !delivery ||
    target === "delivered" ||
    (code &&
      [code.toLowerCase(), getCountry(code)?.name.toLowerCase()].includes(
        target,
      ))
  )
    return settings;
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
      /^(under|below|less than|up to|max)\s+(usd|thb|gbp|eur|฿|£|€|\$)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(usd|thb|gbp|eur|baht|dollars)?$/,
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
  return (
    op === "up to" || op === "max" ? converted <= limit : converted < limit
  )
    ? "Within budget"
    : "Over budget";
}

export function webPrice({ listed }: WebLink) {
  return listed
    ? `Web listing: ${formatPrice(listed.price, listed.currency)} ${listed.currency} · Unverified`
    : "";
}

export function compareSearchOffers(
  offers: SearchOffer[],
  settings: Partial<AppSettings>,
) {
  const currency = settings.displayCurrency || "USD";
  const home = resolveDestination(settings.shipToCountry, currency, settings);
  return offers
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
          )[0]
        : undefined;
      const title = `${seller?.name ?? offer.distributorId} · ${formatPrice(offer.price, offer.currency)} ${offer.currency}`;
      const detail =
        route && home
          ? `Est. ${formatPrice(route.total, currency)} ${currency} to ${home.countryCode}${route.via ? ` via ${route.via}` : " direct"} · ${route.shipping === 0 ? "Free shipping" : `Shipping ${formatPrice(route.shipping, currency)}`}`
          : home
            ? `No delivery estimate to ${home.countryCode} · ${deliveryInfo(seller, home, offer.productId).label}`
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
