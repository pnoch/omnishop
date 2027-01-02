import { formatPrice } from "@shared/currency";
import { getDistributorById } from "@shared/distributors";
import { matchesPartCode } from "../shared/search-match";
import { storeSource } from "../shared/store-search";
import {
  storePriceRange,
  type WebLink,
} from "../shared/web-discovery";
import { rrrCodeMatchLabel, rrrCostKey } from "../shared/rrr-search";
import type { ProductGroup } from "./grouped-search";
import { convertPrice } from "./currency";
import { landedCostOptions, resolveDestination } from "./destination";
import { parcelKey, parseAmount, pricedRoutes } from "./delivery-routes";
import { ebayOfferSummary, groupSummary } from "./group-summary";
import {
  compareSearchOffers,
  storeSummary,
  type ComparisonSettings,
  type StoreShippingState,
} from "./search-offers";
import type {
  AppSettings,
  DistributorListing,
  Product,
} from "./types";

export const COMPARISON_ITEMS_KEY = "comparison_items";
export const MAX_COMPARISON_ITEMS = 4;

export type ComparisonAvailability = "in_stock" | "out_of_stock" | "unknown";

export interface ComparisonItem {
  id: string;
  kind: "catalog" | "store" | "ebay" | "rrr" | "saved";
  title: string;
  subtitle: string;
  source: string;
  url: string | null;
  imageUrl: string | null;
  price: number | null;
  currency: string | null;
  priceLabel: string;
  deliveredTotal: number | null;
  deliveredLabel: string;
  shippingState: StoreShippingState;
  shippingLabel: string;
  availability: ComparisonAvailability;
  availabilityLabel: string;
  condition: string | null;
  country: string | null;
  evidence: string | null;
  destination: string | null;
  displayCurrency: string;
  addedAt: number;
}

export interface ComparisonBuildContext {
  home: ComparisonSettings;
  budget: string;
  costs: Record<string, string>;
  code?: string;
}

function shippingStateFromQuote(
  quote: { cost: number; destination: string | null } | undefined,
  destination: string | undefined,
): StoreShippingState {
  if (!quote) return "unknown";
  if (destination && quote.destination !== destination) return "unknown";
  return quote.cost === 0 ? "free" : "quoted";
}

function roundTotal(value: number | null) {
  return value === null ? null : Math.round(value * 100) / 100;
}

function deliveredLabel(
  total: number | null,
  currency: string,
  destination: string | null,
  fallback: string,
) {
  if (total === null || !Number.isFinite(total)) return fallback;
  return `Est. ${formatPrice(total, currency)} ${currency}${destination ? ` to ${destination}` : ""}`;
}

export function comparisonItemFromGroup(
  group: ProductGroup,
  context: ComparisonBuildContext,
  now = Date.now(),
): ComparisonItem | undefined {
  const currency = context.home.displayCurrency || "USD";
  const destination = context.home.shipToCountry ?? null;
  if (group.kind === "ebay") {
    const item = group.item;
    const offer = ebayOfferSummary(item, context.home, context.budget);
    const state = shippingStateFromQuote(item.shippingQuote, destination ?? undefined);
    const evidence = context.code
      ? matchesPartCode(context.code, item.title)
        ? "OEM code in title · Fitment unverified"
        : "Possible match · Check OEM code"
      : null;
    return {
      id: group.id,
      kind: "ebay",
      title: item.title,
      subtitle: `eBay${item.market ? ` ${item.market}` : ""}${item.seller ? ` · ${item.seller}` : ""}`,
      source: `eBay${item.market ? ` ${item.market}` : ""}`,
      url: item.regionalUrl ?? item.url,
      imageUrl: item.imageUrl,
      price: item.price,
      currency: item.currency,
      priceLabel: offer.item,
      deliveredTotal: offer.total,
      deliveredLabel: offer.delivered || offer.shipping,
      shippingState: state,
      shippingLabel: offer.shipping,
      availability: "in_stock",
      availabilityLabel: "Active listing",
      condition: item.condition,
      country: item.country ?? null,
      evidence,
      destination,
      displayCurrency: currency,
      addedAt: now,
    };
  }
  if (group.kind === "parts") {
    const info = groupSummary(group, {
      home: context.home,
      budget: context.budget,
      costs: context.costs,
      code: context.code,
    });
    if (info.kind !== "parts") return;
    const first = info.rows[0];
    const offer = first.item;
    const manualCost = parseAmount(
      context.costs[rrrCostKey(offer.itemId, context.home.shipToCountry)] ?? "",
    );
    const state: StoreShippingState =
      first.amount === null
        ? "unknown"
        : manualCost === 0
          ? "free"
          : manualCost !== null
            ? "quoted"
            : "unknown";
    const convertedTotal =
      first.amount === null
        ? null
        : roundTotal(
            currency === "EUR"
              ? first.amount
              : convertPrice(first.amount, "EUR", currency),
          );
    const evidence = context.code
      ? `${rrrCodeMatchLabel(offer, context.code)} · Fitment unverified`
      : group.code
        ? "Fitment unverified"
        : "Possible match";
    return {
      id: group.id,
      kind: "rrr",
      title: info.title,
      subtitle: [offer.seller, offer.sellerCountryName ?? offer.sellerCountry]
        .filter(Boolean)
        .join(" · "),
      source: "RRR",
      url: offer.url,
      imageUrl: offer.imageUrl,
      price: offer.price,
      currency: offer.currency,
      priceLabel: first.price,
      deliveredTotal: convertedTotal,
      deliveredLabel:
        convertedTotal !== null
          ? `Manual estimate ${formatPrice(convertedTotal, currency)} ${currency}${context.home.shipToCountry ? ` to ${context.home.shipToCountry}` : ""}`
          : "Delivery estimate unknown",
      shippingState: state,
      shippingLabel:
        state === "free"
          ? "Free manual shipping"
          : state === "quoted"
            ? "Manual shipping quote"
            : "Delivery estimate unknown",
      availability:
        offer.availability === "instant" ? "in_stock" : "unknown",
      availabilityLabel:
        offer.availability === "instant"
          ? "Ready to ship"
          : "Check availability",
      condition: "Used",
      country: offer.sellerCountry ?? null,
      evidence,
      destination,
      displayCurrency: currency,
      addedAt: now,
    };
  }
  if (group.kind === "catalog") {
    const rows = compareSearchOffers(group.offers, context.home);
    const first = rows[0];
    if (!first) {
      return {
        id: group.id,
        kind: "catalog",
        title: group.product.name,
        subtitle: `${group.product.brand} · ${group.product.category}`,
        source: "Catalog",
        url: null,
        imageUrl: null,
        price: null,
        currency: null,
        priceLabel: "No recent price",
        deliveredTotal: null,
        deliveredLabel: "No recent in-stock price",
        shippingState: "unknown",
        shippingLabel: "Shipping unknown",
        availability: "unknown",
        availabilityLabel: "Price unknown",
        condition: null,
        country: null,
        evidence: "Open to check distributor prices",
        destination,
        displayCurrency: currency,
        addedAt: now,
      };
    }
    const seller = getDistributorById(first.distributorId);
    return {
      id: group.id,
      kind: "catalog",
      title: group.product.name,
      subtitle: `${group.product.brand} · ${group.product.category}`,
      source: seller?.name ?? first.distributorId,
      url: first.url,
      imageUrl: null,
      price: Number.isFinite(first.item) ? first.item : null,
      currency,
      priceLabel: first.title,
      deliveredTotal: Number.isFinite(first.total)
        ? roundTotal(first.total)
        : null,
      deliveredLabel: first.detail,
      shippingState: Number.isFinite(first.total) ? "estimated" : "unknown",
      shippingLabel: Number.isFinite(first.total)
        ? "Estimated delivery route"
        : "Shipping unknown",
      availability: Number.isFinite(first.item) ? "in_stock" : "unknown",
      availabilityLabel: Number.isFinite(first.item)
        ? "In stock when checked"
        : "Check availability",
      condition: null,
      country: seller?.countryCode ?? null,
      evidence: "Distributor price",
      destination,
      displayCurrency: currency,
      addedAt: now,
    };
  }
  if (group.kind === "link" && group.item.store) return comparisonItemFromStore(group.item, context, now);
  return undefined;
}

export function comparisonItemFromStore(
  item: WebLink,
  context: ComparisonBuildContext,
  now = Date.now(),
): ComparisonItem | undefined {
  const store = item.store;
  if (!store) return;
  const currency = context.home.displayCurrency || "USD";
  const destination = context.home.shipToCountry ?? null;
  const summary = storeSummary(store, context.budget, false, context.home);
  const range = storePriceRange(store);
  const source = store.trackingKey ? storeSource(store.trackingKey) : undefined;
  return {
    id: comparisonItemIdForStore(item)!,
    kind: "store",
    title: item.title,
    subtitle: item.host,
    source: item.host,
    url: item.url,
    imageUrl: store.image ?? null,
    price: range?.min ?? null,
    currency: range?.currency ?? null,
    priceLabel: summary.price,
    deliveredTotal: roundTotal(summary.total),
    deliveredLabel:
      summary.total !== null
        ? deliveredLabel(summary.total, currency, destination, summary.detail)
        : "Shipping unknown",
    shippingState: summary.shippingState,
    shippingLabel: summary.shippingLabel,
    availability: store.available ? "in_stock" : "out_of_stock",
    availabilityLabel: store.available ? "Available" : "Sold out",
    condition: null,
    country: source?.countryCode ?? null,
    evidence:
      range && range.min !== range.max
        ? "Starting price; range varies by variant"
        : null,
    destination,
    displayCurrency: currency,
    addedAt: now,
  };
}

function savedCondition(product: Product) {
  const text = product.marketplace?.variant ?? "";
  if (/^used\b/i.test(text)) return "Used";
  if (/^refurbished\b/i.test(text)) return "Refurbished";
  if (/^new\b/i.test(text)) return "New";
  return null;
}

export function comparisonItemFromSavedProduct(
  product: Product,
  settings?: Partial<AppSettings> | null,
  displayCurrency?: string,
  now = Date.now(),
): ComparisonItem {
  const currency = displayCurrency || settings?.displayCurrency || "USD";
  const destination = settings?.shipToCountry ?? null;
  const listings = product.listings ?? [];
  const inStock = listings.filter(
    (listing) => listing.stockStatus === "in_stock" && listing.price > 0,
  );
  const pricedListings = inStock.length
    ? inStock
    : listings.filter((listing) => listing.price > 0);
  const best = pricedListings
    .map((listing) => ({
      listing,
      converted: convertPrice(listing.price, listing.currency, currency),
    }))
    .filter(
      (
        row,
      ): row is {
        listing: (typeof pricedListings)[number];
        converted: number;
      } => row.converted !== null && Number.isFinite(row.converted),
    )
    .sort((a, b) => a.converted - b.converted)[0]?.listing;
  const seller = best ? getDistributorById(best.distributorId) : undefined;
  const hasInStock = listings.some(
    (listing) => listing.stockStatus === "in_stock",
  );
  const allOut =
    listings.length > 0 &&
    listings.every((listing) => listing.stockStatus === "out_of_stock");
  const availability: ComparisonAvailability = hasInStock
    ? "in_stock"
    : allOut
      ? "out_of_stock"
      : "unknown";
  const home =
    settings?.shipToCountry
      ? resolveDestination(settings.shipToCountry, currency, settings)
      : null;
  let deliveredTotal: number | null = null;
  let shippingState: StoreShippingState = "unknown";
  let shippingLabel = "Shipping unknown";
  if (best && best.stockStatus === "in_stock" && home) {
    const listing: DistributorListing = {
      ...best,
      lastChecked: new Date().toISOString(),
      priceHistory: [],
    };
    const route = pricedRoutes(
      listing,
      home,
      landedCostOptions(
        settings?.taxExempt,
        settings?.includeImportEstimate,
        product.category,
      ),
      product.id,
    )[0];
    if (route) {
      deliveredTotal = roundTotal(route.total);
      const forwarding = route.via
        ? (route.flatFee ?? 0) + (route.parcelFee ?? 0)
        : 0;
      const sellerShipping = Math.max(0, route.shipping - forwarding);
      const quote = parseAmount(
        home.parcelEstimates?.[parcelKey(home, product.id)]?.sellerQuotes?.[
          `${best.distributorId}:${home.countryCode}`
        ] ?? "",
      );
      shippingState =
        sellerShipping === 0 ? "free" : quote !== null ? "quoted" : "estimated";
      shippingLabel =
        shippingState === "free"
          ? `Free seller shipping to ${home.countryCode}`
          : shippingState === "quoted"
            ? `Seller shipping quoted to ${home.countryCode}`
            : `Estimated shipping to ${home.countryCode}`;
    }
  }
  return {
    id: `saved:${product.id}`,
    kind: "saved",
    title: product.name,
    subtitle: product.modelNumber,
    source: seller?.name ?? product.brand,
    url: best?.url ?? null,
    imageUrl: product.imageUrl ?? null,
    price: best?.price ?? null,
    currency: best?.currency ?? null,
    priceLabel:
      best !== undefined
        ? `${formatPrice(best.price, best.currency)} ${best.currency}`
        : "No price",
    deliveredTotal,
    deliveredLabel:
      deliveredTotal !== null
        ? deliveredLabel(
            deliveredTotal,
            home?.currency ?? currency,
            destination,
            "Shipping unknown",
          )
        : "Shipping unknown",
    shippingState,
    shippingLabel,
    availability,
    availabilityLabel:
      availability === "in_stock"
        ? "In stock"
        : availability === "out_of_stock"
          ? "Out of stock"
          : "Availability unknown",
    condition: savedCondition(product),
    country:
      seller?.countryCode ??
      storeSource(product.id)?.countryCode ??
      null,
    evidence:
      product.category === "Used car parts"
        ? "Fitment unverified"
        : product.marketplace
          ? "Manual marketplace listing"
          : product.retailVariant
            ? `Exact variant: ${product.retailVariant.title}`
            : null,
    destination,
    displayCurrency: currency,
    addedAt: now,
  };
}

export function parseComparisonItems(raw: string | null): ComparisonItem[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const result: ComparisonItem[] = [];
  const seen = new Set<string>();
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const id = "id" in item && typeof item.id === "string" ? item.id : "";
    const title =
      "title" in item && typeof item.title === "string" ? item.title : "";
    const kind =
      "kind" in item &&
      (item.kind === "catalog" ||
        item.kind === "store" ||
        item.kind === "ebay" ||
        item.kind === "rrr" ||
        item.kind === "saved")
        ? item.kind
        : null;
    if (!id || !title || !kind || seen.has(id)) continue;
    const price = "price" in item && typeof item.price === "number" ? item.price : null;
    const deliveredTotal =
      "deliveredTotal" in item && typeof item.deliveredTotal === "number"
        ? item.deliveredTotal
        : null;
    const shippingState =
      "shippingState" in item &&
      (item.shippingState === "free" ||
        item.shippingState === "quoted" ||
        item.shippingState === "estimated" ||
        item.shippingState === "unknown")
        ? item.shippingState
        : "unknown";
    const availability =
      "availability" in item &&
      (item.availability === "in_stock" ||
        item.availability === "out_of_stock" ||
        item.availability === "unknown")
        ? item.availability
        : "unknown";
    const text = (key: string) =>
      key in item && typeof item[key] === "string" ? item[key] : "";
    const nullableText = (key: string) =>
      key in item && typeof item[key] === "string" ? item[key] : null;
    const addedAt =
      "addedAt" in item && typeof item.addedAt === "number" ? item.addedAt : 0;
    seen.add(id);
    result.push({
      id,
      kind,
      title: title.slice(0, 300),
      subtitle: text("subtitle"),
      source: text("source"),
      url: nullableText("url"),
      imageUrl: nullableText("imageUrl"),
      price,
      currency: nullableText("currency"),
      priceLabel: text("priceLabel") || "Check price",
      deliveredTotal,
      deliveredLabel: text("deliveredLabel") || "Delivery unknown",
      shippingState,
      shippingLabel: text("shippingLabel") || "Shipping unknown",
      availability,
      availabilityLabel: text("availabilityLabel") || "Availability unknown",
      condition: nullableText("condition"),
      country: nullableText("country"),
      evidence: nullableText("evidence"),
      destination: nullableText("destination"),
      displayCurrency: text("displayCurrency") || "USD",
      addedAt: addedAt > 0 ? addedAt : Date.now(),
    });
    if (result.length === MAX_COMPARISON_ITEMS) break;
  }
  return result;
}

export function addComparisonItem(
  list: ComparisonItem[],
  item: ComparisonItem,
): ComparisonItem[] {
  if (list.some((existing) => existing.id === item.id))
    return list.map((existing) => (existing.id === item.id ? item : existing));
  if (list.length >= MAX_COMPARISON_ITEMS) return list;
  return [...list, item];
}

export function removeComparisonItem(
  list: ComparisonItem[],
  id: string,
): ComparisonItem[] {
  return list.filter((item) => item.id !== id);
}

export function comparisonItemIdForStore(item: WebLink) {
  return item.store
    ? `store:${item.host}:${item.store.trackingKey ?? item.url}`
    : undefined;
}

export function comparisonItemIdForGroup(group: ProductGroup) {
  if (group.kind === "link" && group.item.store)
    return comparisonItemIdForStore(group.item);
  return group.id;
}
