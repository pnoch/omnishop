import { lazy, Suspense, useState, type ReactNode } from "react";
import { UsedPartsSearch } from "@/components/search/used-parts-search";
import type { RrrSearchListing } from "@/shared/rrr-search";
import { FlatList, View, Text, Pressable } from "react-native";
import { retailerSearchLinks } from "@shared/distributors";
import { openListingUrl } from "@/lib/listing-utils";
import { useColors } from "@/hooks/use-colors";

import { ScreenContainer } from "@/components/screen-container";
import { goBackOrHome } from "@/lib/navigation";
import { shouldEnforceFreeLimits } from "@/lib/pro-features";
import { track } from "@/lib/telemetry";
import type { Product } from "@/lib/types";
import { PaywallScreen } from "@/components/paywall/paywall-screen";
import { TagPickerSheet } from "@/components/tag-picker-sheet";
import { BulkImportModal } from "@/components/search/bulk-import-modal";
import { ManualAddSheet } from "@/components/search/manual-add-sheet";
import { EbayResultsSection } from "@/components/search/ebay-results-section";
import { TrendingSection } from "@/components/home/trending-section";
import { CatalogSearchBar } from "@/components/search/catalog-search-bar";
import { SearchEmptyState } from "@/components/search/search-empty-state";
import { CatalogProductCard } from "@/components/search/catalog-product-card";
import { SearchHeader } from "@/components/search/search-header";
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

export default function SearchScreen({
  mode = "add",
  renderBrowse,
}: {
  mode?: "add" | "discover";
  renderBrowse?: (query: string) => ReactNode;
} = {}) {
  const screen = useSearchScreen();
  const [parts, setParts] = useState(false);
  const [rrrPrefill, setRrrPrefill] = useState<RrrSearchListing | null>(null);
  const colors = useColors();
  const retailerLinks = retailerSearchLinks(screen.query);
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
    recentSearches,
    selectedCategory,
    setSelectedCategory,
    selectedBrand,
    setSelectedBrand,
    catalogSort,
    setCatalogSort,
    filtersExpanded,
    setFiltersExpanded,
    bulkVisible,
    setBulkVisible,
    manualVisible,
    setManualVisible,
    manualPrefill,
    setManualPrefill,
    ebayPrefill,
    setEbayPrefill,
    trackedIds,
    tagDefinitions,
    selectedTagIds,
    setSelectedTagIds,
    tagMatchMode,
    setTagMatchMode,
    loadData,
    handleSearchSubmit,
    handleClearRecent,
    handleDiscover,
    handleManualAdded,
    handleAdd,
    handleTagPress,
    catalog,
  } = screen;
  const { deferredQuery, tagCounts, categories, brands, sortedResults } =
    catalog;

  return (
    <ScreenContainer>
      <SearchHeader
        mode={mode}
        onBack={() => goBackOrHome(router)}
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

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={parts ? "Back to catalog" : "Used car parts"}
        onPress={() => setParts(!parts)}
        style={{
          minHeight: 44,
          justifyContent: "center",
          paddingHorizontal: 16,
        }}
      >
        <Text style={{ color: colors.primaryText, fontWeight: "600" }}>
          {parts ? "‹ Back to catalog" : "Used car parts ›"}
        </Text>
      </Pressable>
      {parts ? (
        <UsedPartsSearch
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
          <CatalogSearchBar
            query={query}
            onQueryChange={setQuery}
            onSearchSubmit={handleSearchSubmit}
            placeholder={
              mode === "discover" ? "Search the catalog..." : undefined
            }
          />

          {/* Results. The filter chrome lives in the list's ListHeaderComponent so it
          scrolls away with the content (QA round 16: as flex siblings the tag
          chips + category/brand pill rows + sort bar consumed the whole screen
          and squeezed the results list into a ~324px strip at the bottom). */}
          <FlatList
            showsVerticalScrollIndicator={true}
            style={{ flex: 1 }}
            data={mode === "discover" && !query.trim() ? [] : sortedResults}
            keyExtractor={(item) => item.id}
            initialNumToRender={10}
            windowSize={5}
            maxToRenderPerBatch={8}
            updateCellsBatchingPeriod={50}
            contentContainerStyle={{ paddingBottom: 24 }}
            ListHeaderComponent={
              <View>
                {renderBrowse?.(query)}
                <SearchListHeader
                  mode={mode}
                  query={query}
                  recentSearches={recentSearches}
                  onSelectRecent={setQuery}
                  onClearRecent={handleClearRecent}
                  tagDefinitions={tagDefinitions}
                  selectedTagIds={selectedTagIds}
                  tagMatchMode={tagMatchMode}
                  tagCounts={tagCounts}
                  onToggleTag={(tagId) =>
                    setSelectedTagIds((prev) =>
                      prev.includes(tagId)
                        ? prev.filter((t) => t !== tagId)
                        : [...prev, tagId],
                    )
                  }
                  onChangeTagMode={setTagMatchMode}
                  onClearTags={() => setSelectedTagIds([])}
                  categories={categories}
                  brands={brands}
                  selectedCategory={selectedCategory}
                  onCategoryChange={setSelectedCategory}
                  selectedBrand={selectedBrand}
                  onBrandChange={setSelectedBrand}
                  catalogSort={catalogSort}
                  onSortChange={setCatalogSort}
                  filtersExpanded={filtersExpanded}
                  onShowFilters={() => setFiltersExpanded(true)}
                  onHideFilters={() => setFiltersExpanded(false)}
                  resultCount={sortedResults.length}
                />

                <Suspense fallback={null}>
                  <FacebookResultsSection
                    query={deferredQuery}
                    onTrack={(url) => {
                      setEbayPrefill(null);
                      setManualPrefill(url);
                      setManualVisible(true);
                    }}
                  />
                </Suspense>

                <EbayResultsSection
                  query={deferredQuery}
                  onTrack={(listing) => {
                    setEbayPrefill(listing);
                    setManualPrefill(listing.url);
                    setManualVisible(true);
                  }}
                />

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
              </View>
            }
            ListEmptyComponent={
              mode === "discover" && !query.trim() ? undefined : (
                <SearchEmptyState
                  query={query}
                  selectedTagIds={selectedTagIds}
                  hasMarketplaceResults={query.trim().length >= 2}
                />
              )
            }
            ListFooterComponent={
              <SearchDiscoverFooter
                query={query}
                discovering={discovering}
                aiUnavailable={aiUnavailable}
                onDiscover={handleDiscover}
              />
            }
            renderItem={({ item }) => (
              <View style={{ paddingHorizontal: 16 }}>
                <CatalogProductCard
                  product={item as Product}
                  isTracked={trackedIds.has(item.id)}
                  isAdding={adding === item.id}
                  onAdd={handleAdd}
                  onTagPress={handleTagPress}
                  onOpen={(p) => router.push(`/product/${p.id}`)}
                />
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
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/route-error-boundary";
