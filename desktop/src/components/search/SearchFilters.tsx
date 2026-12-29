import type { TagDefinition } from "../../../../lib/types";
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
}) {
  const style =
    "rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 py-2 px-3 max-w-48 text-sm font-medium";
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
      {(selectedCategory || selectedBrand) && (
        <button
          onClick={() => {
            onSelectCategory(null);
            onSelectBrand(null);
          }}
          className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 ml-1"
        >
          Clear
        </button>
      )}

      {searchTagIds.length > 0 && (
        <p className="text-xs text-gray-500 dark:text-gray-400 px-1">
          Showing watchlist matches only.
        </p>
      )}
    </div>
  );
}
