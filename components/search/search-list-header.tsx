import { useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/use-colors";
import type { GroupedSearch } from "@/hooks/use-grouped-search";
import type { useSearchScreen } from "@/hooks/use-search-screen";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { Heading } from "@/components/ui/heading";
import { TagFilterRow } from "@/components/tag-filter-row";
import { RecentSearches } from "./recent-searches";
import { PillFilterRow } from "./pill-filter-row";
import { ShoppingPreferences } from "./search-header";
import { SearchTools } from "./product-group";
import { ExtendedSearchFilters } from "./extended-search-filters";
import { SavedSearches } from "./saved-searches";
import { SavedSearchChanges } from "./saved-search-changes";
import { useComparisonOptional } from "@/components/compare/comparison-context";
import type { SavedSearch } from "@/lib/saved-searches";
import type { SavedSearchChangeSummary } from "@/lib/saved-search-snapshots";

function Chip({
  label,
  text = label,
  onPress,
  active = false,
  children,
}: {
  label: string;
  text?: string;
  onPress: () => void;
  active?: boolean;
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={() => {
        if (Platform.OS !== "web")
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={{
        minHeight: 44,
        paddingHorizontal: 14,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 6,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: active ? c.foreground : c.border,
        backgroundColor: active ? c.foreground : c.surface,
      }}
    >
      {children}
      <Text
        style={{
          color: active ? c.surface : c.foreground,
          fontWeight: "600",
          fontSize: 13,
        }}
      >
        {text}
      </Text>
    </Pressable>
  );
}

export function SearchListHeader({
  screen,
  search,
  browse,
  onSelectRecent,
  onManualAdd,
  onBulkImport,
  onParts,
  backToCatalog,
  edit,
  savedSearches = [],
  savedSearchMessage,
  savedSearchChanges,
  isSearchSaved = false,
  onSaveSearch,
  onApplySavedSearch,
  onRemoveSavedSearch,
}: {
  screen: ReturnType<typeof useSearchScreen>;
  search: GroupedSearch;
  browse: boolean;
  onSelectRecent: (q: string) => void;
  onManualAdd: () => void;
  onBulkImport: () => void;
  onParts: () => void;
  backToCatalog: boolean;
  edit: () => void;
  savedSearches?: SavedSearch[];
  savedSearchMessage?: string;
  savedSearchChanges?: SavedSearchChangeSummary | null;
  isSearchSaved?: boolean;
  onSaveSearch?: () => void;
  onApplySavedSearch?: (search: SavedSearch) => void;
  onRemoveSavedSearch?: (id: string) => void;
}) {
  const c = useColors();
  const [sort, setSort] = useState(false);
  const comparison = useComparisonOptional();
  const {
    query,
    filtersExpanded,
    setFiltersExpanded,
    selectedCategory,
    selectedBrand,
    selectedTagIds,
    catalogSort,
    catalog,
  } = screen;
  const catalogFilters = [selectedCategory, selectedBrand, ...selectedTagIds].filter(
    Boolean,
  ).length;
  const filters = catalogFilters + search.activeFilterCount;
  const active = filtersExpanded || filters > 0;
  const clearAllFilters = () => {
    screen.setSelectedCategory(null);
    screen.setSelectedBrand(null);
    screen.setSelectedTagIds([]);
    search.clearFilters();
  };
  const matches = catalog.tagFilteredResults;
  const categories = [
    ...new Set(
      matches
        .filter((p) => !selectedBrand || p.brand === selectedBrand)
        .map((p) => p.category),
    ),
  ];
  const brands = [
    ...new Set(
      matches
        .filter((p) => !selectedCategory || p.category === selectedCategory)
        .map((p) => p.brand),
    ),
  ];
  const count = search.groups.filter((group) => group.kind === "catalog").length;
  return (
    <View style={{ gap: 6 }}>
      {browse && (
        <Heading
          level={1}
          style={{
            marginHorizontal: 16,
            marginTop: 8,
            color: c.foreground,
            fontWeight: "800",
            fontSize: 26,
          }}
        >
          Browse products
        </Heading>
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {!browse && (
          <>
            <Chip
              label={filtersExpanded ? "Hide filters" : "Show filters"}
              text={filters ? `Filters · ${filters}` : "Filters"}
              active={active}
              onPress={() => setFiltersExpanded(!filtersExpanded)}
            >
              <IconSymbol
                name="slider.horizontal.3"
                size={16}
                color={active ? c.surface : c.foreground}
              />
            </Chip>
            <Chip
              label="Sort catalog"
              active={sort}
              text={
                catalogSort === "relevance"
                  ? "Sort by ⌄"
                  : `By ${catalogSort} ⌄`
              }
              onPress={() => setSort(!sort)}
            />
            {filters > 0 && (
              <Chip label="Clear filters" onPress={clearAllFilters} />
            )}
            {query.trim().length > 0 && onSaveSearch && (
              <Chip
                label={isSearchSaved ? "Saved search" : "Save search"}
                text={isSearchSaved ? "Saved ✓" : "Save search"}
                active={isSearchSaved}
                onPress={onSaveSearch}
              />
            )}
          </>
        )}
        {comparison && comparison.items.length > 0 && (
          <Chip
            label={`Compare products (${comparison.items.length})`}
            text={`Compare · ${comparison.items.length}`}
            onPress={() => screen.router.push("/compare-items" as never)}
          />
        )}
        {search.text && !search.webMessage && (
          <Chip
            label="Search the web with Brave"
            text="Search web ↗"
            onPress={() => void search.search()}
          />
        )}
        <Chip
          label={backToCatalog ? "Back to catalog" : "Used car parts"}
          text={backToCatalog ? "‹ Back to catalog" : "Used car parts"}
          onPress={onParts}
        />
        <Chip
          label="Add product manually or import marketplace link"
          text="Manual add"
          onPress={onManualAdd}
        />
        <Chip
          label="Bulk import products"
          text="Bulk import"
          onPress={onBulkImport}
        />
        {search.ebay?.kind === "results" && (
          <Chip
            label={
              search.lowest
                ? "Restore eBay order"
                : search.home.shipToCountry
                  ? "Sort eBay by delivered total"
                  : "Sort eBay by item price"
            }
            onPress={search.togglePrice}
          />
        )}
      </ScrollView>
      {!browse && sort && (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 6,
            paddingHorizontal: 16,
          }}
        >
          {(["relevance", "name", "brand"] as const).map((key) => (
            <Chip
              key={key}
              active={catalogSort === key}
              label={`Sort by ${key}`}
              text={key[0].toUpperCase() + key.slice(1)}
              onPress={() => {
                screen.setCatalogSort(key);
                setSort(false);
              }}
            />
          ))}
        </View>
      )}
      {!browse && filtersExpanded && (
        <>
          {Object.keys(screen.tagDefinitions).length > 0 && (
            <TagFilterRow
              tagDefinitions={screen.tagDefinitions}
              selectedTagIds={selectedTagIds}
              tagMatchMode={screen.tagMatchMode}
              counts={catalog.tagCounts}
              onToggleTag={(id) =>
                screen.setSelectedTagIds((prev) =>
                  prev.includes(id)
                    ? prev.filter((x) => x !== id)
                    : [...prev, id],
                )
              }
              onChangeMode={screen.setTagMatchMode}
              onClearAll={() => screen.setSelectedTagIds([])}
            />
          )}
          <PillFilterRow
            label="Category"
            options={categories}
            selected={selectedCategory}
            onSelect={screen.setSelectedCategory}
            colors={c}
          />
          <PillFilterRow
            label="Brand"
            options={brands}
            selected={selectedBrand}
            onSelect={screen.setSelectedBrand}
            colors={c}
          />
          <ExtendedSearchFilters search={search} />
          {filters > 0 && (
            <View style={{ alignSelf: "flex-start", marginLeft: 16 }}>
              <Chip label="Clear filters" onPress={clearAllFilters} />
            </View>
          )}
        </>
      )}
      <ShoppingPreferences search={search} />
      <SavedSearches
        searches={savedSearches}
        message={savedSearchMessage}
        onSelect={onApplySavedSearch ?? (() => {})}
        onRemove={onRemoveSavedSearch ?? (() => {})}
      />
      <SavedSearchChanges summary={savedSearchChanges ?? null} />
      {comparison?.message ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ marginHorizontal: 16, color: c.muted, fontSize: 12 }}
        >
          {comparison.message}
        </Text>
      ) : null}
      {search.activeFilterCount > 0 && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ marginHorizontal: 16, color: c.muted, fontSize: 13 }}
        >
          Showing {search.groups.length} result
          {search.groups.length === 1 ? "" : "s"} matching filters.
        </Text>
      )}
      {!query && !browse && (
        <RecentSearches
          searches={screen.recentSearches}
          onSelect={onSelectRecent}
          onClear={screen.handleClearRecent}
        />
      )}
      <SearchTools search={search} edit={edit} />
      {!browse && count > 0 && (
        <Text
          accessibilityRole="header"
          style={{
            marginHorizontal: 16,
            marginTop: 6,
            marginBottom: 12,
            color: c.foreground,
            fontWeight: "800",
            fontSize: 21,
          }}
        >
          {query.trim()
            ? `${count} model${count === 1 ? "" : "s"}`
            : "Browse products"}
        </Text>
      )}
    </View>
  );
}
