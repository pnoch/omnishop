import { CURRENCIES } from "@shared/currency";
import {
  activeSearchFilterCount,
  emptySearchFilters,
  type SearchConditionFilter,
  type SearchFilters,
  type SearchShippingFilter,
} from "./search-filters";

export const SAVED_SEARCHES_KEY = "saved_searches";
export const MAX_SAVED_SEARCHES = 8;

export interface SavedCatalogFilters {
  category: string | null;
  brand: string | null;
  tagIds: string[];
  tagMatchMode: "any" | "all";
}

export interface SavedSearchInput {
  query: string;
  filters: SearchFilters;
  displayCurrency?: string;
  catalog?: SavedCatalogFilters;
}

export interface SavedSearch {
  id: string;
  query: string;
  filters: SearchFilters;
  displayCurrency: string;
  catalog: SavedCatalogFilters;
  savedAt: number;
}

function emptyCatalogFilters(): SavedCatalogFilters {
  return { category: null, brand: null, tagIds: [], tagMatchMode: "any" };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeSavedCatalogFilters(
  input: unknown,
): SavedCatalogFilters {
  if (!isRecord(input)) return emptyCatalogFilters();
  const category =
    typeof input.category === "string" &&
    input.category.trim() !== "" &&
    input.category.length <= 120
      ? input.category.trim()
      : null;
  const brand =
    typeof input.brand === "string" &&
    input.brand.trim() !== "" &&
    input.brand.length <= 120
      ? input.brand.trim()
      : null;
  const tagIds = Array.isArray(input.tagIds)
    ? [
        ...new Set(
          input.tagIds
            .filter(
              (id): id is string =>
                typeof id === "string" && id.trim() !== "" && id.length <= 120,
            )
            .map((id) => id.trim()),
        ),
      ].slice(0, 50)
    : [];
  return {
    category,
    brand,
    tagIds,
    tagMatchMode: input.tagMatchMode === "all" ? "all" : "any",
  };
}

export function normalizeSavedSearchFilters(input: unknown): SearchFilters {
  const base = emptySearchFilters();
  if (!isRecord(input)) return base;
  const price = (value: unknown) =>
    typeof value === "string" && value.trim().length <= 20
      ? value.trim()
      : "";
  const condition: SearchConditionFilter =
    input.condition === "new" ||
    input.condition === "used" ||
    input.condition === "refurbished"
      ? input.condition
      : "any";
  const shipping: SearchShippingFilter =
    input.shipping === "free" || input.shipping === "known"
      ? input.shipping
      : "any";
  const country =
    typeof input.country === "string" && /^[A-Z]{2}$/.test(input.country)
      ? input.country
      : null;
  const source =
    typeof input.source === "string" &&
    input.source.trim() !== "" &&
    input.source.length <= 200
      ? input.source.trim()
      : null;
  return {
    ...base,
    minPrice: price(input.minPrice),
    maxPrice: price(input.maxPrice),
    availableOnly: input.availableOnly === true,
    condition,
    country,
    source,
    shipping,
  };
}

function normalizeQuery(query: string) {
  return query.trim().replace(/\s+/g, " ");
}

export function savedSearchSignature(input: SavedSearchInput) {
  const query = normalizeQuery(input.query).toLowerCase();
  const filters = normalizeSavedSearchFilters(input.filters);
  const catalog = normalizeSavedCatalogFilters(input.catalog);
  const currency =
    typeof input.displayCurrency === "string" &&
    CURRENCIES.includes(input.displayCurrency.toUpperCase())
      ? input.displayCurrency.toUpperCase()
      : "USD";
  return JSON.stringify([query, filters, catalog, currency]);
}

export function createSavedSearch(
  input: SavedSearchInput,
  now = Date.now(),
): SavedSearch | undefined {
  const query = normalizeQuery(input.query);
  if (!query || query.length > 300) return;
  const displayCurrency =
    typeof input.displayCurrency === "string" &&
    CURRENCIES.includes(input.displayCurrency.toUpperCase())
      ? input.displayCurrency.toUpperCase()
      : "USD";
  const filters = normalizeSavedSearchFilters(input.filters);
  const catalog = normalizeSavedCatalogFilters(input.catalog);
  return {
    id: savedSearchSignature({ query, filters, catalog, displayCurrency }),
    query,
    filters,
    displayCurrency,
    catalog,
    savedAt: Number.isFinite(now) && now > 0 ? now : Date.now(),
  };
}

export function savedSearchLabel(search: SavedSearch) {
  const count =
    activeSearchFilterCount(search.filters) +
    [search.catalog.category, search.catalog.brand, ...search.catalog.tagIds]
      .filter(Boolean).length;
  return count > 0
    ? `${search.query} · ${count} filter${count === 1 ? "" : "s"}`
    : search.query;
}

export function parseSavedSearches(raw: string | null): SavedSearch[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const result: SavedSearch[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const query = "query" in item && typeof item.query === "string" ? item.query : "";
    const savedAt =
      "savedAt" in item && typeof item.savedAt === "number" ? item.savedAt : 0;
    const displayCurrency =
      "displayCurrency" in item && typeof item.displayCurrency === "string"
        ? item.displayCurrency
        : undefined;
    const filters =
      "filters" in item
        ? normalizeSavedSearchFilters(item.filters)
        : emptySearchFilters();
    const catalog = "catalog" in item ? item.catalog : undefined;
    const entry = createSavedSearch(
      { query, filters, displayCurrency, catalog },
      savedAt || Date.now(),
    );
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    result.push(entry);
    if (result.length === MAX_SAVED_SEARCHES) break;
  }
  return result;
}

export function addSavedSearch(
  list: SavedSearch[],
  entry: SavedSearch,
): SavedSearch[] {
  return [
    entry,
    ...list.filter((item) => item.id !== entry.id),
  ].slice(0, MAX_SAVED_SEARCHES);
}

export function removeSavedSearch(
  list: SavedSearch[],
  id: string,
): SavedSearch[] {
  return list.filter((item) => item.id !== id);
}
