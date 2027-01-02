import type { TagDefinition } from "../../../../lib/types";
import type { GroupedSearch } from "../../../../hooks/use-grouped-search";
import { priceFilterStatus } from "../../../../lib/search-filters";
import { TagFilterRow } from "../TagFilterRow";
import { CATALOG_SORT_OPTIONS, type CatalogSort } from "../search-chrome";

export function SearchFilters({
  tagDefinitions,
  searchTagIds,
  searchTagMode,
  tagCounts,
  onToggleTag,
  onChangeTagMode,
  onClearTags,
  categories,
  selectedCategory,
  onSelectCategory,
  brands,
  selectedBrand,
  onSelectBrand,
  catalogSort,
  onCatalogSort,
  s,
}: {
  tagDefinitions: Record<string, TagDefinition>;
  searchTagIds: string[];
  searchTagMode: "any" | "all";
  tagCounts: Record<string, number>;
  onToggleTag: (tagId: string) => void;
  onChangeTagMode: (mode: "any" | "all") => void;
  onClearTags: () => void;
  categories: string[];
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
  brands: string[];
  selectedBrand: string | null;
  onSelectBrand: (brand: string | null) => void;
  catalogSort: CatalogSort;
  onCatalogSort: (sort: CatalogSort) => void;
  s?: GroupedSearch;
}) {
  const style =
    "rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 py-2 px-3 max-w-48 text-sm font-medium";
  const priceInput =
    "rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 py-2 px-3 w-24 text-sm font-medium";
  const currency = s?.home.displayCurrency || "USD";
  const price = s ? priceFilterStatus(s.filters) : null;
  function filter(
    label: string,
    options: string[],
    selected: string | null,
    select: (value: string | null) => void,
  ) {
    if (!selected && options.length < 2) return null;
    return (
      <select
        aria-label={label}
        className={style}
        value={selected ?? ""}
        onChange={(e) => select(e.target.value || null)}
      >
        <option value="">{label}</option>
        {selected && !options.includes(selected) && <option>{selected}</option>}
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {Object.keys(tagDefinitions).length > 0 && (
        <TagFilterRow
          tagDefinitions={tagDefinitions}
          selectedTagIds={searchTagIds}
          tagMatchMode={searchTagMode}
          counts={tagCounts}
          onToggleTag={onToggleTag}
          onChangeMode={onChangeTagMode}
          onClearAll={onClearTags}
        />
      )}

      {filter("Category", categories, selectedCategory, onSelectCategory)}
      {filter("Brand", brands, selectedBrand, onSelectBrand)}
      {s && (
        <>
          <input
            aria-label={`Minimum price (${currency})`}
            className={priceInput}
            inputMode="decimal"
            value={s.filters.minPrice}
            placeholder={`Min ${currency}`}
            onChange={(e) => s.updateFilters({ minPrice: e.target.value })}
          />
          <input
            aria-label={`Maximum price (${currency})`}
            className={priceInput}
            inputMode="decimal"
            value={s.filters.maxPrice}
            placeholder={`Max ${currency}`}
            onChange={(e) => s.updateFilters({ maxPrice: e.target.value })}
          />
          <select
            aria-label="Availability"
            className={style}
            value={s.filters.availableOnly ? "available" : "any"}
            onChange={(e) =>
              s.updateFilters({ availableOnly: e.target.value === "available" })
            }
          >
            <option value="any">Availability</option>
            <option value="available">Available only</option>
          </select>
          {s.filterOptions.conditions.length > 0 && (
            <select
              aria-label="Condition"
              className={style}
              value={s.filters.condition}
              onChange={(e) =>
                s.updateFilters({
                  condition:
                    e.target.value === "new" ||
                    e.target.value === "used" ||
                    e.target.value === "refurbished"
                      ? e.target.value
                      : "any",
                })
              }
            >
              <option value="any">Condition</option>
              {s.filterOptions.conditions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Shipping"
            className={style}
            value={s.filters.shipping}
            onChange={(e) =>
              s.updateFilters({
                shipping:
                  e.target.value === "free" || e.target.value === "known"
                    ? e.target.value
                    : "any",
              })
            }
          >
            <option value="any">Shipping</option>
            <option value="free">Free shipping</option>
            <option value="known">Shipping known</option>
          </select>
          {s.filterOptions.countries.length > 0 && (
            <select
              aria-label="Country"
              className={style}
              value={s.filters.country ?? ""}
              onChange={(e) =>
                s.updateFilters({ country: e.target.value || null })
              }
            >
              <option value="">Country</option>
              {s.filterOptions.countries.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
          {s.filterOptions.sources.length > 1 && (
            <select
              aria-label="Source"
              className={style}
              value={s.filters.source ?? ""}
              onChange={(e) =>
                s.updateFilters({ source: e.target.value || null })
              }
            >
              <option value="">Source</option>
              {s.filterOptions.sources.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </>
      )}
      <select
        className={style}
        aria-label="Sort by"
        value={catalogSort}
        onChange={(e) => {
          const option = CATALOG_SORT_OPTIONS.find(
            (o) => o.key === e.target.value,
          );
          if (option) onCatalogSort(option.key);
        }}
      >
        {CATALOG_SORT_OPTIONS.map((o) => (
          <option key={o.key} value={o.key}>
            Sort by {o.label}
          </option>
        ))}
      </select>
      {(selectedCategory || selectedBrand || (s?.activeFilterCount ?? 0) > 0) && (
        <button
          onClick={() => {
            onSelectCategory(null);
            onSelectBrand(null);
            s?.clearFilters();
          }}
          className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 ml-1"
        >
          Clear filters
        </button>
      )}

      {price?.error && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 px-1">
          {price.error}
        </p>
      )}
      {s && s.activeFilterCount > 0 && (
        <p role="status" className="text-xs text-gray-500 dark:text-gray-400 px-1">
          Showing {s.groups.length} result
          {s.groups.length === 1 ? "" : "s"} matching filters.
        </p>
      )}
      {searchTagIds.length > 0 && (
        <p className="text-xs text-gray-500 dark:text-gray-400 px-1">
          Showing watchlist matches only.
        </p>
      )}
    </div>
  );
}
