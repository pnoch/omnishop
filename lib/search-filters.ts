import { getCountry } from "@shared/countries";
import { getDistributorById } from "@shared/distributors";
import { isRefurbished, type EbaySearchListing } from "../shared/ebay-search";
import { rrrCostKey, type RrrSearchListing } from "../shared/rrr-search";
import { storePriceRange, type SearchOffer, type WebLink } from "../shared/web-discovery";
import { storeSource } from "../shared/store-search";
import { convertPrice } from "./currency";
import { landedCostOptions, resolveDestination } from "./destination";
import { parseAmount, pricedRoutes } from "./delivery-routes";
import type { ProductGroup } from "./grouped-search";
import type { ComparisonSettings } from "./search-offers";
import type { DistributorListing } from "./types";

export type SearchConditionFilter = "any" | "new" | "used" | "refurbished";
export type SearchShippingFilter = "any" | "free" | "known";

export type SearchFilters = {
  minPrice: string;
  maxPrice: string;
  availableOnly: boolean;
  condition: SearchConditionFilter;
  country: string | null;
  source: string | null;
  shipping: SearchShippingFilter;
};

export function emptySearchFilters(): SearchFilters {
  return {
    minPrice: "",
    maxPrice: "",
    availableOnly: false,
    condition: "any",
    country: null,
    source: null,
    shipping: "any",
  };
}

export type SearchFilterOption = {
  value: string;
  label: string;
};

export type SearchFilterOptions = {
  sources: SearchFilterOption[];
  countries: SearchFilterOption[];
  conditions: SearchFilterOption[];
};

export type SearchFilterContext = {
  home: ComparisonSettings;
  costs: Record<string, string>;
};

export function activeSearchFilterCount(filters: SearchFilters) {
  return [
    !!filters.minPrice.trim() || !!filters.maxPrice.trim(),
    filters.availableOnly,
    filters.condition !== "any",
    !!filters.country,
    !!filters.source,
    filters.shipping !== "any",
  ].filter(Boolean).length;
}

function priceBound(raw: string) {
  const text = raw.trim().replace(",", ".");
  if (!text) return { value: null, invalid: false };
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(text))
    return { value: null, invalid: true };
  return { value: Number(text), invalid: false };
}

export function priceFilterStatus(filters: SearchFilters) {
  const min = priceBound(filters.minPrice);
  const max = priceBound(filters.maxPrice);
  const error = min.invalid || max.invalid
    ? "Enter prices with up to two decimals."
    : min.value !== null && max.value !== null && min.value > max.value
      ? "Minimum price is above maximum price."
      : "";
  return { min: min.value, max: max.value, error };
}

function priceFilterActive(filters: SearchFilters) {
  return !!filters.minPrice.trim() || !!filters.maxPrice.trim();
}

function amountInRange(
  amount: number | null,
  bounds: { min: number | null; max: number | null },
) {
  if (amount === null || !Number.isFinite(amount)) return false;
  if (bounds.min !== null && amount < bounds.min) return false;
  if (bounds.max !== null && amount > bounds.max) return false;
  return true;
}

function rangeInBounds(
  min: number,
  max: number,
  bounds: { min: number | null; max: number | null },
) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return false;
  if (bounds.min !== null && max < bounds.min) return false;
  if (bounds.max !== null && min > bounds.max) return false;
  return true;
}

function normalizedCode(value: string | null | undefined) {
  const code = value?.trim().toUpperCase();
  return code && /^[A-Z]{2}$/.test(code) ? code : null;
}

function countryLabel(code: string) {
  return getCountry(code)?.name ?? code;
}

function groupSource(group: ProductGroup): SearchFilterOption | null {
  if (group.kind === "catalog")
    return { value: "catalog", label: "Catalog" };
  if (group.kind === "parts") return { value: "rrr", label: "RRR" };
  if (group.kind === "ebay") {
    const market = group.item.market;
    return market
      ? { value: `ebay:${market}`, label: `eBay ${market}` }
      : { value: "ebay", label: "eBay" };
  }
  return group.item.store
    ? { value: `store:${group.item.host}`, label: group.item.host }
    : { value: `web:${group.item.host}`, label: `${group.item.host} (web)` };
}

function ebayCondition(
  condition: string | null,
): Exclude<SearchConditionFilter, "any"> | "other" | null {
  const text = condition?.trim();
  if (!text) return null;
  if (isRefurbished(text)) return "refurbished";
  if (/^(used|pre[- ]owned)$/i.test(text)) return "used";
  if (/^(new|brand new)$/i.test(text)) return "new";
  return "other";
}

function groupCountries(group: ProductGroup) {
  const codes: string[] = [];
  if (group.kind === "ebay") {
    const code = normalizedCode(group.item.country);
    if (code) codes.push(code);
  } else if (group.kind === "parts") {
    for (const offer of group.offers) {
      const code = normalizedCode(offer.sellerCountry);
      if (code) codes.push(code);
    }
  } else if (group.kind === "catalog") {
    for (const offer of group.offers) {
      const code = normalizedCode(
        getDistributorById(offer.distributorId)?.countryCode,
      );
      if (code) codes.push(code);
    }
  } else if (group.item.store?.trackingKey) {
    const code = normalizedCode(
      storeSource(group.item.store.trackingKey)?.countryCode,
    );
    if (code) codes.push(code);
  }
  return codes;
}

export function searchFilterOptions(groups: ProductGroup[]): SearchFilterOptions {
  const sources = new Map<string, SearchFilterOption>();
  const countries = new Map<string, SearchFilterOption>();
  const conditions = new Map<string, SearchFilterOption>();
  for (const group of groups) {
    const source = groupSource(group);
    if (source) sources.set(source.value, source);
    for (const code of groupCountries(group)) {
      if (!countries.has(code))
        countries.set(code, { value: code, label: countryLabel(code) });
    }
    if (group.kind === "ebay") {
      const condition = ebayCondition(group.item.condition);
      if (condition && condition !== "other")
        conditions.set(condition, {
          value: condition,
          label: condition[0]!.toUpperCase() + condition.slice(1),
        });
    } else if (group.kind === "parts" && group.offers.length) {
      conditions.set("used", { value: "used", label: "Used" });
    }
  }
  const order = ["new", "used", "refurbished"];
  return {
    sources: [...sources.values()].sort((a, b) =>
      a.label.localeCompare(b.label),
    ),
    countries: [...countries.values()].sort((a, b) =>
      a.label.localeCompare(b.label),
    ),
    conditions: [...conditions.values()].sort(
      (a, b) => order.indexOf(a.value) - order.indexOf(b.value),
    ),
  };
}

function routeIsFree(route: {
  via?: string | null;
  shipping: number;
  flatFee?: number;
  parcelFee?: number;
}) {
  const forwarding = route.via
    ? (route.flatFee ?? 0) + (route.parcelFee ?? 0)
    : 0;
  return Math.max(0, route.shipping - forwarding) === 0;
}

function routeMatchesHome(
  route: { via?: string | null },
  home: ComparisonSettings,
) {
  return (
    !home.requestedVia ||
    (!!home.viaCode && route.via === home.viaCode)
  );
}

function catalogOfferRoute(
  offer: SearchOffer,
  home: ComparisonSettings,
  destination: ReturnType<typeof resolveDestination>,
) {
  if (!destination) return null;
  const listing: DistributorListing = {
    distributorId: offer.distributorId,
    productId: offer.productId,
    price: offer.price,
    currency: offer.currency,
    stockStatus: offer.stockStatus,
    url: offer.url,
    lastChecked: new Date(offer.fetchedAt).toISOString(),
    priceHistory: [],
  };
  return (
    pricedRoutes(
      listing,
      destination,
      landedCostOptions(home.taxExempt, home.includeImportEstimate, offer.category),
      offer.productId,
    ).find((route) => routeMatchesHome(route, home)) ?? null
  );
}

function storeRoute(
  item: WebLink,
  home: ComparisonSettings,
  destination: ReturnType<typeof resolveDestination>,
) {
  const store = item.store;
  if (!destination || !store?.trackingKey) return null;
  const source = storeSource(store.trackingKey);
  const priceRange = storePriceRange(store);
  if (!source || !priceRange) return null;
  const listing: DistributorListing = {
    distributorId: source.distributorId,
    productId: store.trackingKey,
    price: priceRange.min,
    currency: priceRange.currency,
    stockStatus: !store.available
      ? "out_of_stock"
      : priceRange.min === priceRange.max
        ? "in_stock"
        : "unknown",
    url: "",
    lastChecked: new Date(store.fetchedAt ?? Date.now()).toISOString(),
    priceHistory: [],
  };
  return (
    pricedRoutes(
      listing,
      destination,
      landedCostOptions(home.taxExempt, home.includeImportEstimate, source.category),
    ).find((route) => routeMatchesHome(route, home)) ?? null
  );
}

function shippingMatches(
  filter: SearchShippingFilter,
  known: boolean,
  free: boolean,
) {
  if (filter === "any") return true;
  return filter === "free" ? free : known;
}

function ebayShippingState(
  item: EbaySearchListing,
  home: ComparisonSettings,
) {
  const quote = item.shippingQuote;
  if (!quote) return { known: false, free: false };
  const known =
    !home.shipToCountry || quote.destination === home.shipToCountry;
  return { known, free: known && quote.cost === 0 };
}

function matchesCatalogOffer(
  offer: SearchOffer,
  filters: SearchFilters,
  bounds: { min: number | null; max: number | null },
  priceActive: boolean,
  home: ComparisonSettings,
  destination: ReturnType<typeof resolveDestination>,
) {
  if (filters.availableOnly && offer.stockStatus !== "in_stock") return false;
  if (filters.country) {
    const code = normalizedCode(
      getDistributorById(offer.distributorId)?.countryCode,
    );
    if (code !== filters.country) return false;
  }
  if (priceActive) {
    const amount = convertPrice(
      offer.price,
      offer.currency,
      home.displayCurrency || "USD",
    );
    if (!amountInRange(amount, bounds)) return false;
  }
  if (filters.shipping !== "any") {
    const route = catalogOfferRoute(offer, home, destination);
    if (!route) return false;
    if (!shippingMatches(filters.shipping, true, routeIsFree(route)))
      return false;
  }
  return true;
}

function matchesRrrOffer(
  offer: RrrSearchListing,
  filters: SearchFilters,
  bounds: { min: number | null; max: number | null },
  priceActive: boolean,
  home: ComparisonSettings,
  costs: Record<string, string>,
) {
  if (filters.availableOnly && offer.availability !== "instant") return false;
  if (
    filters.country &&
    normalizedCode(offer.sellerCountry) !== filters.country
  )
    return false;
  if (priceActive) {
    const amount = convertPrice(
      offer.price,
      offer.currency,
      home.displayCurrency || "USD",
    );
    if (!amountInRange(amount, bounds)) return false;
  }
  if (filters.shipping !== "any") {
    if (!home.shipToCountry) return false;
    const amount = parseAmount(
      costs[rrrCostKey(offer.itemId, home.shipToCountry)] ?? "",
    );
    if (amount === null) return false;
    if (!shippingMatches(filters.shipping, true, amount === 0)) return false;
  }
  return true;
}

export function filterSearchGroups(
  groups: ProductGroup[],
  filters: SearchFilters,
  context: SearchFilterContext,
) {
  const bounds = priceFilterStatus(filters);
  const priceActive = priceFilterActive(filters);
  const home = context.home;
  const currency = home.displayCurrency || "USD";
  const destination = resolveDestination(
    home.shipToCountry,
    currency,
    home,
  );
  const result: ProductGroup[] = [];
  for (const group of groups) {
    const source = groupSource(group);
    if (filters.source && source?.value !== filters.source) continue;
    if (group.kind === "ebay") {
      const item = group.item;
      if (
        filters.condition !== "any" &&
        ebayCondition(item.condition) !== filters.condition
      )
        continue;
      if (
        filters.country &&
        normalizedCode(item.country) !== filters.country
      )
        continue;
      if (priceActive) {
        const amount =
          item.price !== null && item.currency
            ? convertPrice(item.price, item.currency, currency)
            : null;
        if (!amountInRange(amount, bounds)) continue;
      }
      if (filters.shipping !== "any") {
        const state = ebayShippingState(item, home);
        if (!shippingMatches(filters.shipping, state.known, state.free))
          continue;
      }
      result.push(group);
    } else if (group.kind === "parts") {
      if (filters.condition !== "any" && filters.condition !== "used") continue;
      const offers = group.offers.filter((offer) =>
        matchesRrrOffer(
          offer,
          filters,
          bounds,
          priceActive,
          home,
          context.costs,
        ),
      );
      if (!offers.length) continue;
      result.push(
        offers.length === group.offers.length
          ? group
          : { ...group, offers },
      );
    } else if (group.kind === "catalog") {
      if (filters.condition !== "any") continue;
      const offers = group.offers.filter((offer) =>
        matchesCatalogOffer(
          offer,
          filters,
          bounds,
          priceActive,
          home,
          destination,
        ),
      );
      const offerFiltersActive =
        filters.availableOnly ||
        !!filters.country ||
        filters.shipping !== "any" ||
        priceActive;
      if (offerFiltersActive && !offers.length) continue;
      result.push(
        offers.length === group.offers.length
          ? group
          : { ...group, offers },
      );
    } else if (group.item.store) {
      const store = group.item.store;
      if (filters.condition !== "any") continue;
      if (filters.availableOnly && !store.available) continue;
      const sourceInfo = store.trackingKey
        ? storeSource(store.trackingKey)
        : undefined;
      if (
        filters.country &&
        normalizedCode(sourceInfo?.countryCode) !== filters.country
      )
        continue;
      if (priceActive) {
        const range = storePriceRange(store);
        if (!range) continue;
        const min =
          range.currency === currency
            ? range.min
            : convertPrice(range.min, range.currency, currency);
        const max =
          range.currency === currency
            ? range.max
            : convertPrice(range.max, range.currency, currency);
        if (min === null || max === null || !rangeInBounds(min, max, bounds))
          continue;
      }
      if (filters.shipping !== "any") {
        const route = storeRoute(group.item, home, destination);
        if (!route) continue;
        if (!shippingMatches(filters.shipping, true, routeIsFree(route)))
          continue;
      }
      result.push(group);
    } else {
      if (
        filters.condition !== "any" ||
        filters.availableOnly ||
        filters.country ||
        filters.shipping !== "any" ||
        priceActive
      )
        continue;
      result.push(group);
    }
  }
  return result;
}
