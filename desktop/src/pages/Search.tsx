import { useLocation, useNavigate } from "react-router";
import { useEffect, useRef, useState } from "react";
import { useStoreAction } from "@/components/search/use-store-action";
import { useEntitlements } from "@/hooks/use-entitlements";
import { storage } from "../storage";
import { useSavedSearches } from "../../../hooks/use-saved-searches";
import { useComparisonItems } from "../../../hooks/use-comparison-items";
import { ComparisonContext } from "../../../components/compare/comparison-context";
import {
  createSavedSearch,
  type SavedSearch,
} from "../../../lib/saved-searches";
import { SavedSearches } from "../components/search/SavedSearches";
import { SavedSearchChanges } from "../components/search/SavedSearchChanges";
import {
  compareSearchSnapshots,
  snapshotSearchResults,
  type SavedSearchChangeSummary,
  type SavedSearchSnapshot,
} from "../../../lib/saved-search-snapshots";
import { UsedParts } from "../components/search/UsedParts";
import { Tools, desktopSearch } from "../components/search/ProductGroup";
import { useGroupedSearch } from "../../../hooks/use-grouped-search";
import {
  constraintNotice,
  mergeFollowUp,
  type PartsIntent,
  shoppingQuery,
} from "@shared/shopping-query";
import { retailerSearchLinks } from "@shared/distributors";
import { externalLinkHandler } from "../lib/open-external";
import { useCatalogSearch } from "../hooks/use-catalog-search";
import { TagPickerDialog } from "../components/search/TagPickerDialog";
import { BulkImportDialog } from "../components/search/BulkImportDialog";
import { ManualAddDialog } from "../components/search/ManualAddDialog";
import { SearchResults } from "../components/search/SearchResults";
import { SearchHeader } from "../components/search/SearchHeader";
import { SearchFilters } from "../components/search/SearchFilters";
import { SearchPreferences } from "../components/search/SearchPreferences";
import { RECENT_KEY, recordRecent } from "../components/search-chrome";

const savedSearchStore = {
  getSavedSearches: () => storage.getSavedSearches(),
  saveSearch: (input: Parameters<typeof storage.saveSearch>[0]) =>
    storage.saveSearch(input),
  removeSavedSearch: (id: string) => storage.removeSavedSearch(id),
};
const comparisonStore = {
  getComparisonItems: () => storage.getComparisonItems(),
  addComparisonItem: (item: Parameters<typeof storage.addComparisonItem>[0]) =>
    storage.addComparisonItem(item),
  removeComparisonItem: (id: string) => storage.removeComparisonItem(id),
  clearComparisonItems: () => storage.clearComparisonItems(),
};

export function Search() {
  const location = useLocation();
  return (
    <SearchPage
      key={location.search}
      params={new URLSearchParams(location.search)}
    />
  );
}

function SearchPage({ params }: { params: URLSearchParams }) {
  const navigate = useNavigate();
  const initialQuery = params.get("q") ?? "";
  const [parts, setParts] = useState(false);
  const search = useCatalogSearch({
    initialQuery,
    focusOnLoad: !initialQuery || params.get("focus") === "1",
    onDiscovered: (productId) => navigate(`/product/${productId}`),
  });

  const lastQuery = useRef(initialQuery);
  const [submission, submit] = useState<
    | {
        query: string;
        manual?: PartsIntent;
      }
    | undefined
  >(initialQuery ? { query: initialQuery } : undefined);
  const submitted = submission?.query === search.query;
  const grouped = useGroupedSearch(
    search.query,
    search.sortedResults,
    submitted,
    desktopSearch,
    search.watchlistProducts,
    submitted ? submission?.manual : undefined,
    search.catalogSort === "relevance",
  );
  const intent = grouped.intent;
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
    search.setQuery(value);
    setSavedSearchChanges(null);
    setPendingSavedSearch(null);
  };
  const catalogFilters = {
    category: search.selectedCategory,
    brand: search.selectedBrand,
    tagIds: search.searchTagIds,
    tagMatchMode: search.searchTagMode,
  };
  const currentSavedSearch = createSavedSearch({
    query: search.query,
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
    if (!search.query.trim()) return;
    const savedId = currentSavedSearch?.id;
    void savedSearches
      .save({
        query: search.query,
        filters: grouped.filters,
        displayCurrency: grouped.home.displayCurrency || "USD",
        catalog: catalogFilters,
      })
      .then(() => {
        if (!savedId) return;
        setSavedSearchChanges(null);
        setPendingSavedSearch(null);
        return storage.saveSavedSearchSnapshot(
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
    void storage.removeSavedSearchSnapshot(id).catch(() => {});
    if (savedSearchChanges?.savedSearchId === id) setSavedSearchChanges(null);
  };
  const applySavedSearch = (saved: SavedSearch) => {
    lastQuery.current = saved.query;
    changeQuery(saved.query);
    search.setRecentSearches(recordRecent(saved.query));
    submit({ query: saved.query });
    grouped.updateFilters(saved.filters);
    search.setSelectedCategory(saved.catalog.category);
    search.setSelectedBrand(saved.catalog.brand);
    search.setSearchTagIds(saved.catalog.tagIds);
    search.setSearchTagMode(saved.catalog.tagMatchMode);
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
      .then(() => storage.getSavedSearchSnapshot(saved.id))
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
      search.query !== pendingSavedSearch.query ||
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
    void storage.saveSavedSearchSnapshot(snapshot).catch(() => {});
    queueMicrotask(() => {
      setSavedSearchChanges(summary);
      setPendingSavedSearch(null);
    });
  }, [
    pendingSavedSearch,
    submitted,
    search.query,
    grouped.loading,
    grouped.groups,
    grouped.home,
    grouped.budget,
    grouped.costs,
    grouped.code,
  ]);
  const resultProps = {
    trackedIds: search.trackedIds,
    pendingTags: search.pendingTags,
    tagDefinitions: search.tagDefinitions,
    query: search.query,
    discovering: search.discovering,
    discoverError: search.discoverError,
    onOpen: (id: string) => navigate(`/product/${id}`),
    onAdd: search.handleAdd,
    onAssignTags: search.setTagPickerFor,
    onDiscover: search.handleDiscover,
  };
  const request = shoppingQuery(search.query);
  const { isPro } = useEntitlements();
  const storeAction = useStoreAction({
    storage,
    isPro,
    trackedIds: search.trackedIds,
    onSaved: (id) => search.setTrackedIds((prev) => new Set([...prev, id])),
    onOpen: resultProps.onOpen,
  });
  const notice = grouped.retailNotice ?? constraintNotice(request);
  return (
    <ComparisonContext.Provider value={comparison}>
    <div className="p-4 sm:p-6 space-y-4 max-w-6xl mx-auto">
      {parts && (
        <button onClick={() => setParts(false)} className="min-h-11 underline">
          Back to catalog
        </button>
      )}
      {parts ? (
        <UsedParts
          initial={intent}
          onAdded={() => navigate("/watchlist")}
          onSubmit={(text, manual) => {
            const query = [text, request.budget, request.delivery]
              .filter(Boolean)
              .join(" ");
            search.setQuery(query);
            submit({ query, manual });
            setParts(false);
          }}
        />
      ) : (
        <>
          <SearchHeader
            onParts={() => setParts(true)}
            partsLabel={
              intent ? "Search used parts for this query" : "Used car parts"
            }
            query={search.query}
            onQuery={changeQuery}
            recentSearches={search.recentSearches}
            onRecent={(value) => {
              lastQuery.current = value;
              changeQuery(value);
            }}
            onClearRecent={() => {
              localStorage.removeItem(RECENT_KEY);
              search.setRecentSearches([]);
            }}
            onBulkOpen={() => search.setBulkOpen(true)}
            onManualOpen={() => search.openManual(search.query)}
            inputRef={search.inputRef}
            onEnter={() => {
              const next =
                mergeFollowUp(lastQuery.current, search.query) ??
                search.query.trim();
              if (next !== search.query) search.setQuery(next);
              lastQuery.current = next;
              search.setRecentSearches(recordRecent(next));
              submit({
                query: next,
                manual: submitted ? submission?.manual : undefined,
              });
            }}
            discoveredCount={search.discoveredProducts.length}
          />

          <SavedSearches
            searches={savedSearches.savedSearches}
            message={savedSearches.message}
            onSelect={applySavedSearch}
            onRemove={removeSaved}
          />
          <SavedSearchChanges summary={savedSearchChanges} />
          {(comparison.message || comparison.items.length > 0) && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              {comparison.items.length > 0 && (
                <button
                  type="button"
                  className="rounded-full border border-gray-200 dark:border-gray-700 px-3 py-2 font-medium"
                  onClick={() => navigate("/compare-items")}
                >
                  Compare products ({comparison.items.length})
                </button>
              )}
              {comparison.message && (
                <span role="status" className="text-xs text-gray-500 dark:text-gray-400">
                  {comparison.message}
                </span>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SearchFilters
              s={grouped}
              tagDefinitions={search.tagDefinitions}
              searchTagIds={search.searchTagIds}
              searchTagMode={search.searchTagMode}
              tagCounts={search.tagCounts}
              onToggleTag={(id) =>
                search.setSearchTagIds((prev) =>
                  prev.includes(id)
                    ? prev.filter((x) => x !== id)
                    : [...prev, id],
                )
              }
              onChangeTagMode={search.setSearchTagMode}
              onClearTags={() => search.setSearchTagIds([])}
              categories={search.availableCategories}
              selectedCategory={search.selectedCategory}
              onSelectCategory={search.setSelectedCategory}
              brands={search.availableBrands}
              selectedBrand={search.selectedBrand}
              onSelectBrand={search.setSelectedBrand}
              catalogSort={search.catalogSort}
              onCatalogSort={search.setCatalogSort}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="rounded-full border border-gray-200 dark:border-gray-700 px-3 py-2 text-sm font-medium disabled:opacity-50"
                disabled={!search.query.trim()}
                aria-pressed={isCurrentSaved}
                onClick={saveCurrentSearch}
              >
                {isCurrentSaved ? "Saved ✓" : "Save search"}
              </button>
              <SearchPreferences s={grouped} />
            </div>
          </div>
          <Tools s={grouped} edit={() => setParts(true)} />
          {notice && <p>{notice}</p>}
          <SearchResults
            storeAction={storeAction}
            {...resultProps}
            s={grouped}
            onAdded={() => navigate("/watchlist")}
          />
          {(grouped.stores.length > 0 ||
            retailerSearchLinks(request.terms).length > 0) && (
            <details className="my-3 text-sm">
              <summary>
                Search other stores (external links, no monitoring)
              </summary>
              {grouped.stores.map((link) => (
                <a
                  key={link.url}
                  className="block py-2 underline"
                  href={link.url}
                  onClick={externalLinkHandler(link.url)}
                >
                  {link.label} ↗
                </a>
              ))}
              {retailerSearchLinks(request.terms).map((link) => (
                <a
                  className="block py-2 underline"
                  key={link.name}
                  href={link.url}
                  onClick={externalLinkHandler(link.url)}
                >
                  {link.name} · {link.note}
                </a>
              ))}
            </details>
          )}
        </>
      )}
      {search.toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-gray-900 text-white px-4 py-2 rounded-lg text-sm shadow-lg"
        >
          {search.toast}
        </div>
      )}

      <TagPickerDialog
        open={search.tagPickerFor !== null}
        productId={search.tagPickerFor}
        tagDefinitions={search.tagDefinitions}
        pendingTags={search.pendingTags}
        newTagName={search.newTagName}
        onNewTagName={search.setNewTagName}
        onToggleTag={search.toggleTag}
        onCreateTag={() => void search.handleCreateTag()}
        onClear={search.clearTags}
        onClose={() => search.setTagPickerFor(null)}
      />

      <BulkImportDialog
        open={search.bulkOpen}
        text={search.bulkText}
        onTextChange={search.setBulkText}
        matchedCount={search.bulkPreview.matched.length}
        unmatched={search.bulkPreview.unmatched}
        newCount={search.bulkNew.length}
        importing={search.bulkImporting}
        onImport={search.handleBulkImport}
        onClose={() => search.setBulkOpen(false)}
      />

      <ManualAddDialog
        open={search.manualOpen}
        pasteText={search.pasteText}
        onPasteText={search.setPasteText}
        urlInput={search.urlInput}
        onUrlInput={search.setUrlInput}
        urlParsing={search.urlParsing}
        manualParsing={search.manualParsing}
        manualError={search.manualError}
        manualProgress={search.manualProgress}
        manualTimedOut={search.manualTimedOut}
        manualRetrying={search.manualRetrying}
        manualName={search.manualName}
        onManualName={search.setManualName}
        manualModel={search.manualModel}
        onManualModel={search.setManualModel}
        manualBrand={search.manualBrand}
        onManualBrand={search.setManualBrand}
        manualCategory={search.manualCategory}
        onManualCategory={search.setManualCategory}
        manualDescription={search.manualDescription}
        onManualDescription={search.setManualDescription}
        manualDiscovering={search.manualDiscovering}
        brands={search.brands}
        categories={search.categories}
        onManualParse={() => void search.handleManualParse()}
        onUrlFetch={() => void search.handleUrlFetch()}
        onManualAdd={() => void search.handleManualAdd()}
        onManualRetry={() => void search.handleManualRetry()}
        onClose={search.closeManualModal}
      />
    </div>
    </ComparisonContext.Provider>
  );
}
