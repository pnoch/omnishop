import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { UsedPartsSearch } from "@/components/search/used-parts-search";
import { ProductGroupRow, StoreLinks } from "@/components/search/product-group";
import { useGroupedSearch, type SearchApi } from "@/hooks/use-grouped-search";
import { fetchCachedOffers } from "@/lib/price-source";
import {
  fetchEbaySearch,
  fetchRrrSearch,
  fetchWebDiscovery,
  fetchStoreLinks,
  fetchStoreOptions,
} from "@/lib/server-marketplace";
import {
  addComparisonItem,
  addToWatchlist,
  clearComparisonItems,
  getComparisonItems,
  getSavedSearchSnapshot,
  getSavedSearches,
  getSettings,
  getWatchlist,
  removeComparisonItem,
  removeSavedSearch,
  removeSavedSearchSnapshot,
  saveSavedSearchSnapshot,
  saveSearch,
  updateSettings,
} from "@/lib/storage";
import { useSavedSearches } from "@/hooks/use-saved-searches";
import { useComparisonItems } from "@/hooks/use-comparison-items";
import { ComparisonContext } from "@/components/compare/comparison-context";
import { createSavedSearch, type SavedSearch } from "@/lib/saved-searches";
import {
  compareSearchSnapshots,
  snapshotSearchResults,
  type SavedSearchChangeSummary,
  type SavedSearchSnapshot,
} from "@/lib/saved-search-snapshots";
import { useStoreAction } from "@/components/search/use-store-action";
import {
  constraintNotice,
  mergeFollowUp,
  type PartsIntent,
  shoppingQuery,
} from "@shared/shopping-query";
import type { RrrSearchListing } from "@/shared/rrr-search";
import {
  FlatList,
  View,
  Text,
  Pressable,
  useWindowDimensions,
} from "react-native";
import { retailerSearchLinks } from "@shared/distributors";
import { openListingUrl } from "@/lib/listing-utils";
import { useColors } from "@/hooks/use-colors";

import { ScreenContainer } from "@/components/screen-container";
import { goBackOrHome } from "@/lib/navigation";
import { shouldEnforceFreeLimits } from "@/lib/pro-features";
import { track } from "@/lib/telemetry";
import type { ProductGroup } from "@/lib/grouped-search";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "@/components/ui/icon-button";
import { PaywallScreen } from "@/components/paywall/paywall-screen";
import { TagPickerSheet } from "@/components/tag-picker-sheet";
import { BulkImportModal } from "@/components/search/bulk-import-modal";
import { ManualAddSheet } from "@/components/search/manual-add-sheet";
import { TrendingSection } from "@/components/home/trending-section";
import { CatalogSearchBar } from "@/components/search/catalog-search-bar";
import { SearchEmptyState } from "@/components/search/search-empty-state";
import {
  CatalogProductCard,
  resultRows,
} from "@/components/search/catalog-product-card";

import { SearchDiscoverFooter } from "@/components/search/search-discover-footer";
import { SearchListHeader } from "@/components/search/search-list-header";
import { useSearchScreen } from "@/hooks/use-search-screen";

// The Facebook section pulls its own marketplace helpers and probe code.
// Mount it only when a search has results instead of on every search mount.
const FacebookResultsSection = lazy(() =>
  import("@/components/search/facebook-results-section").then((m) => ({
    default: m.FacebookResultsSection,
  })),
);

const api: SearchApi = {
  cache: fetchCachedOffers,
  settings: getSettings,
  updateSettings,
  web: fetchWebDiscovery,
  stores: fetchStoreLinks,
  storeOptions: fetchStoreOptions,
  ebay: fetchEbaySearch,
  rrr: fetchRrrSearch,
};
const savedSearchStore = {
  getSavedSearches,
  saveSearch,
  removeSavedSearch,
};
const comparisonStore = {
  getComparisonItems,
  addComparisonItem,
  removeComparisonItem,
  clearComparisonItems,
};
type SearchProps = {
  mode?: "add" | "discover";
  renderBrowse?: (query: string) => ReactNode;
};
export default function SearchScreen(props: SearchProps = {}) {
  const { q, focus } = useLocalSearchParams<{ q?: string; focus?: string }>();
  const initialQuery = typeof q === "string" ? q : "";
  return (
    <SearchContent
      key={`${focus}:${initialQuery}`}
      {...props}
      initialQuery={initialQuery}
      autoFocus={focus === "1"}
    />
  );
}
function SearchContent({
  mode = "add",
  renderBrowse,
  initialQuery,
  autoFocus,
}: SearchProps & { initialQuery: string; autoFocus: boolean }) {
  const screen = useSearchScreen(initialQuery);
  const { width, fontScale } = useWindowDimensions();
  const [listWidth, setListWidth] = useState(width);
  const insets = useSafeAreaInsets();
  const [parts, setParts] = useState(false);
  const [rrrPrefill, setRrrPrefill] = useState<RrrSearchListing | null>(null);
  const colors = useColors();
  const lastQuery = useRef(initialQuery);
  const [submission, submit] = useState<{
    query: string;
    manual?: PartsIntent;
  }>();
  const request = shoppingQuery(screen.catalog.deferredQuery);
  const retailerLinks = retailerSearchLinks(request.terms);
  const {
    router,
    isPro,
    paywallVisible,
    setPaywallVisible,
    query,
    setQuery,
    adding,
    discovering,
    aiUnavailable,
    setPendingTags,
    pickerItem,
    setPickerItem,
    postAddProduct,
    setPostAddProduct,
    catalogSort,
    bulkVisible,
    setBulkVisible,
    manualVisible,
    setManualVisible,
    manualPrefill,
    setManualPrefill,
    ebayPrefill,
    setEbayPrefill,
    trackedIds,
    selectedTagIds,
    loadData,
    handleSearchSubmit,
    handleDiscover,
    handleManualAdded,
    handleAdd,
    handleTagPress,
    catalog,
  } = screen;
  const { deferredQuery, sortedResults } = catalog;
  const submitted = submission?.query === query;
  const grouped = useGroupedSearch(
    query,
    deferredQuery === query ? sortedResults : [],
    submitted,
    api,
    screen.watchlist,
    submitted ? submission?.manual : undefined,
    catalogSort === "relevance",
  );
  const intent = grouped.intent;
  const notice = grouped.retailNotice ?? constraintNotice(request);
  const savedSearches = useSavedSearches(savedSearchStore);
  const comparison = useComparisonItems(comparisonStore);
  const [pendingSavedSearch, setPendingSavedSearch] = useState<{
    savedSearchId: string;
    query: string;
    baseline: SavedSearchSnapshot | null;
  } | null>(null);
  const [savedSearchChanges, setSavedSearchChanges] =
    useState<SavedSearchChangeSummary | null>(null);
  const changeQuery = (value: string) => {
    submit(undefined);
    setQuery(value);
    setSavedSearchChanges(null);
    setPendingSavedSearch(null);
  };
  const catalogFilters = {
    category: screen.selectedCategory,
    brand: screen.selectedBrand,
    tagIds: selectedTagIds,
    tagMatchMode: screen.tagMatchMode,
  };
  const currentSavedSearch = createSavedSearch({
    query,
    filters: grouped.filters,
    displayCurrency: grouped.home.displayCurrency || "USD",
    catalog: catalogFilters,
  });
  const isCurrentSaved =
    !!currentSavedSearch &&
    savedSearches.savedSearches.some(
      (item) => item.id === currentSavedSearch.id,
    );
  const saveCurrentSearch = () => {
    if (!query.trim()) return;
    const savedId = currentSavedSearch?.id;
    void savedSearches
      .save({
        query,
        filters: grouped.filters,
        displayCurrency: grouped.home.displayCurrency || "USD",
        catalog: catalogFilters,
      })
      .then(() => {
        if (!savedId) return;
        setSavedSearchChanges(null);
        setPendingSavedSearch(null);
        return saveSavedSearchSnapshot(
          snapshotSearchResults(
            grouped.groups,
            {
              home: grouped.home,
              budget: grouped.budget,
              costs: grouped.costs,
              code: grouped.code,
            },
            savedId,
          ),
        );
      })
      .catch(() => {});
  };
  const removeSaved = (id: string) => {
    void savedSearches.remove(id);
    void removeSavedSearchSnapshot(id);
    if (savedSearchChanges?.savedSearchId === id) setSavedSearchChanges(null);
  };
  const applySavedSearch = (saved: SavedSearch) => {
    lastQuery.current = saved.query;
    changeQuery(saved.query);
    submit({ query: saved.query });
    void handleSearchSubmit(saved.query);
    grouped.updateFilters(saved.filters);
    screen.setSelectedCategory(saved.catalog.category);
    screen.setSelectedBrand(saved.catalog.brand);
    screen.setSelectedTagIds(saved.catalog.tagIds);
    screen.setTagMatchMode(saved.catalog.tagMatchMode);
    const currency = grouped.home.displayCurrency || "USD";
    if (saved.displayCurrency !== currency) {
      void grouped
        .setPreferences({
          shipToCountry: grouped.home.shipToCountry,
          displayCurrency: saved.displayCurrency,
        })
        .catch(() => {});
    }
    void Promise.resolve()
      .then(() => getSavedSearchSnapshot(saved.id))
      .catch(() => null)
      .then((baseline) =>
        setPendingSavedSearch({
          savedSearchId: saved.id,
          query: saved.query,
          baseline: baseline ?? null,
        }),
      );
  };
  useEffect(() => {
    if (
      !pendingSavedSearch ||
      !submitted ||
      query !== pendingSavedSearch.query ||
      grouped.loading
    )
      return;
    const snapshot = snapshotSearchResults(
      grouped.groups,
      {
        home: grouped.home,
        budget: grouped.budget,
        costs: grouped.costs,
        code: grouped.code,
      },
      pendingSavedSearch.savedSearchId,
    );
    const summary = pendingSavedSearch.baseline
      ? compareSearchSnapshots(pendingSavedSearch.baseline, snapshot)
      : null;
    void saveSavedSearchSnapshot(snapshot).catch(() => {});
    queueMicrotask(() => {
      setSavedSearchChanges(summary);
      setPendingSavedSearch(null);
    });
  }, [
    pendingSavedSearch,
    submitted,
    query,
    grouped.loading,
    grouped.groups,
    grouped.home,
    grouped.budget,
    grouped.costs,
    grouped.code,
  ]);

  const browse = mode === "discover" && !query.trim();
  const single = sortedResults.length === 1;
  const available = listWidth / fontScale;
  const columns =
    single || available < 350
      ? 1
      : available < 620
        ? 2
        : available < 860
          ? 3
          : 4;
  const rows = resultRows(browse ? [] : grouped.groups, columns);
  const storeAction = useStoreAction({
    storage: { getWatchlist, addToWatchlist },
    trackedIds,
    isPro,
    onPaywall: () => {
      track("paywall_shown");
      setPaywallVisible(true);
    },
    onSaved: (productId, added) => {
      loadData();
      if (added) track("product_added", { productId });
    },
    onOpen: (id) => router.push(`/product/${id}`),
  });
  const renderGroup = (group: ProductGroup) => (
    <ProductGroupRow
      storeAction={storeAction}
      key={group.id}
      group={group}
      search={grouped}
      trackEbay={(listing) => {
        setRrrPrefill(null);
        setEbayPrefill(listing);
        setManualPrefill(listing.url);
        setManualVisible(true);
      }}
      trackRrr={(listing) => {
        setEbayPrefill(null);
        setRrrPrefill(listing);
        setManualPrefill(listing.url);
        setManualVisible(true);
      }}
    />
  );
  return (
    <ComparisonContext.Provider value={comparison}>
      <ScreenContainer>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 16,
          paddingVertical: 12,
          gap: 8,
        }}
      >
        {(mode === "add" || parts) && (
          <IconButton
            icon="arrow.left"
            label={parts ? "Back to catalog" : "Go back"}
            onPress={() => (parts ? setParts(false) : goBackOrHome(router))}
            size={44}
            iconSize={22}
            color={colors.foreground}
          />
        )}
        {parts ? (
          <Text
            style={{
              color: colors.foreground,
              fontWeight: "700",
              fontSize: 20,
            }}
          >
            Used car parts
          </Text>
        ) : (
          <View style={{ flex: 1, minWidth: 0 }}>
            <CatalogSearchBar
              inset={0}
              autoFocus={autoFocus}
              query={query}
              onQueryChange={changeQuery}
              onSearchSubmit={() => {
                const next =
                  mergeFollowUp(lastQuery.current, query) ?? query.trim();
                if (next !== query) setQuery(next);
                lastQuery.current = next;
                void handleSearchSubmit(next);
                submit({
                  query: next,
                  manual:
                    submission?.query === query ? submission.manual : undefined,
                });
              }}
              placeholder={
                mode === "discover"
                  ? "Product, specs or vehicle parts"
                  : undefined
              }
            />
          </View>
        )}
      </View>
      {parts ? (
        <UsedPartsSearch
          initial={intent}
          onSubmit={(value, manual) => {
            const next = [value, request.budget, request.delivery]
              .filter(Boolean)
              .join(" ");
            setQuery(next);
            submit({ query: next, manual });
            setParts(false);
          }}
          onTrack={(listing) => {
            setRrrPrefill(null);
            setEbayPrefill(listing);
            setManualPrefill(listing.url);
            setManualVisible(true);
          }}
          onTrackRrr={(listing) => {
            setEbayPrefill(null);
            setRrrPrefill(listing);
            setManualPrefill(listing.url);
            setManualVisible(true);
          }}
        />
      ) : (
        <>
          <FlatList
            showsVerticalScrollIndicator={true}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            data={rows}
            onLayout={(e) => setListWidth(e.nativeEvent.layout.width)}
            keyExtractor={(item) => item.id}
            initialNumToRender={Math.ceil(8 / columns)}
            windowSize={5}
            maxToRenderPerBatch={Math.ceil(8 / columns)}
            updateCellsBatchingPeriod={50}
            contentContainerStyle={{
              paddingBottom: insets.bottom + (mode === "discover" ? 112 : 32),
            }}
            ListHeaderComponent={
              <View>
                <SearchListHeader
                  screen={screen}
                  search={grouped}
                  browse={browse}
                  savedSearches={savedSearches.savedSearches}
                  savedSearchMessage={savedSearches.message}
                  savedSearchChanges={savedSearchChanges}
                  isSearchSaved={isCurrentSaved}
                  onSaveSearch={saveCurrentSearch}
                  onApplySavedSearch={applySavedSearch}
                  onRemoveSavedSearch={removeSaved}
                  onSelectRecent={(value) => {
                    lastQuery.current = value;
                    changeQuery(value);
                  }}
                  edit={() => setParts(true)}
                  backToCatalog={submitted && !!intent}
                  onParts={() =>
                    submitted && intent ? changeQuery("") : setParts(true)
                  }
                  onManualAdd={() => {
                    setEbayPrefill(null);
                    setManualPrefill(null);
                    setManualVisible(true);
                  }}
                  onBulkImport={() => {
                    if (shouldEnforceFreeLimits() && !isPro) {
                      track("paywall_shown");
                      setPaywallVisible(true);
                      return;
                    }
                    setBulkVisible(true);
                  }}
                />
                {renderBrowse?.(query)}
                {!!notice && (
                  <Text style={{ marginHorizontal: 16, color: colors.muted }}>
                    {notice}
                  </Text>
                )}
              </View>
            }
            ListEmptyComponent={
              grouped.loading ||
              (mode === "discover" && !query.trim()) ? undefined : (
                <SearchEmptyState
                  query={query}
                  selectedTagIds={selectedTagIds}
                  message={grouped.emptyMessage}
                />
              )
            }
            ListFooterComponent={
              <View>
                <StoreLinks search={grouped} />
                <Suspense fallback={null}>
                  <FacebookResultsSection
                    query={request.terms}
                    onTrack={(url) => {
                      setEbayPrefill(null);
                      setManualPrefill(url);
                      setManualVisible(true);
                    }}
                  />
                </Suspense>

                {retailerLinks.length > 0 && (
                  <View style={{ paddingHorizontal: 16, marginVertical: 12 }}>
                    <Text
                      style={{ color: colors.foreground, fontWeight: "600" }}
                    >
                      Search other stores
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      Opens the store website. OmniShop does not monitor these
                      prices.
                    </Text>
                    {retailerLinks.map((link) => (
                      <Pressable
                        key={link.name}
                        accessibilityRole="link"
                        accessibilityLabel={`Search ${link.name}: ${link.note}`}
                        onPress={() => void openListingUrl(link.url)}
                        style={{
                          minHeight: 44,
                          justifyContent: "center",
                          paddingVertical: 6,
                        }}
                      >
                        <Text style={{ color: colors.primaryText }}>
                          {link.name} ↗
                        </Text>
                        <Text style={{ color: colors.muted, fontSize: 12 }}>
                          {link.note}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
                {query.trim().length > 0 && (
                  <View style={{ paddingHorizontal: 16 }}>
                    <TrendingSection query={deferredQuery} />
                  </View>
                )}
                <SearchDiscoverFooter
                  query={query}
                  discovering={discovering}
                  aiUnavailable={aiUnavailable}
                  onDiscover={handleDiscover}
                />
              </View>
            }
            renderItem={({ item: row }) => (
              <View style={{ paddingHorizontal: 16 }}>
                {row.kind !== "grid" ? (
                  renderGroup(row)
                ) : (
                  <>
                    <View
                      accessibilityLabel="Catalog row"
                      style={{
                        flexDirection: "row",
                        gap: 12,
                        marginBottom: 16,
                      }}
                    >
                      {row.cards.map((group) => (
                        <CatalogProductCard
                          key={group.id}
                          group={group}
                          search={grouped}
                          single={single}
                          isTracked={trackedIds.has(group.id)}
                          isAdding={adding === group.id}
                          onAdd={handleAdd}
                          onTagPress={handleTagPress}
                          onOpen={(p) => router.push(`/product/${p.id}`)}
                        />
                      ))}
                      {Array.from(
                        { length: columns - row.cards.length },
                        (_, index) => (
                          <View key={index} style={{ flex: 1 }} />
                        ),
                      )}
                    </View>
                    {row.cards
                      .filter((group) => grouped.expanded[group.id])
                      .map(renderGroup)}
                  </>
                )}
              </View>
            )}
          />
        </>
      )}
      {pickerItem && (
        <TagPickerSheet
          visible={!!pickerItem}
          product={pickerItem}
          onClose={() => setPickerItem(null)}
          onChanged={() => {
            loadData();
          }}
          onApply={(tagIds) => {
            if (!pickerItem) return;
            setPendingTags((prev) => ({ ...prev, [pickerItem.id]: tagIds }));
            setPickerItem(null);
          }}
        />
      )}

      {postAddProduct && (
        <TagPickerSheet
          visible={!!postAddProduct}
          product={postAddProduct}
          onClose={() => {
            setPostAddProduct(null);
            goBackOrHome(router, "/(tabs)/watchlist");
          }}
          onChanged={() => {
            loadData();
          }}
        />
      )}

      <BulkImportModal
        visible={bulkVisible}
        onClose={() => setBulkVisible(false)}
        trackedIds={trackedIds}
        onImported={loadData}
      />

      <ManualAddSheet
        visible={manualVisible}
        onClose={() => {
          setManualVisible(false);
          setEbayPrefill(null);
          setRrrPrefill(null);
          setManualPrefill(null);
        }}
        initialText={manualPrefill ?? query}
        initialEbayListing={ebayPrefill ?? undefined}
        initialRrrListing={rrrPrefill ?? undefined}
        trackedIds={trackedIds}
        onAdded={handleManualAdded}
      />

      <PaywallScreen
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
      />
      </ScreenContainer>
    </ComparisonContext.Provider>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/route-error-boundary";
