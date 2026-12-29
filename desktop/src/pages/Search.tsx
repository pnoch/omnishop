import { useNavigate } from "react-router";
import { useState } from "react";
import { UsedParts } from "../components/search/UsedParts";
import {
  GroupCard,
  Tools,
  desktopSearch,
} from "../components/search/ProductGroup";
import { useGroupedSearch } from "../../../hooks/use-grouped-search";
import {
  constraintNotice,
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
import { RECENT_KEY, recordRecent } from "../components/search-chrome";

export function Search() {
  const navigate = useNavigate();
  const [parts, setParts] = useState(false);
  const search = useCatalogSearch({
    onAdded: () => navigate("/watchlist"),
    onDiscovered: (productId) => navigate(`/product/${productId}`),
  });

  const [submission, submit] = useState<{
    query: string;
    manual?: PartsIntent;
  }>();
  const changeQuery = (value: string) => {
    submit(undefined);
    search.setQuery(value);
  };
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
  const resultProps = {
    trackedIds: search.trackedIds,
    pendingTags: search.pendingTags,
    tagDefinitions: search.tagDefinitions,
    query: search.query,
    searchTagIds: search.searchTagIds,
    discovering: search.discovering,
    discoverError: search.discoverError,
    onOpen: (id: string) => navigate(`/product/${id}`),
    onAdd: search.handleAdd,
    onAssignTags: search.setTagPickerFor,
    onDiscover: search.handleDiscover,
  };
  const request = shoppingQuery(search.query);
  const notice = constraintNotice(request);
  return (
    <div className="p-6 space-y-4 max-w-4xl mx-auto">
      <button
        className="inline-flex min-h-11 items-center text-sm font-medium underline"
        onClick={() => setParts(!parts)}
      >
        {parts
          ? "Back to catalog"
          : intent
            ? "Search used parts for this query"
            : "Used car parts"}
      </button>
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
            query={search.query}
            onQuery={changeQuery}
            recentSearches={search.recentSearches}
            onRecent={changeQuery}
            onClearRecent={() => {
              localStorage.removeItem(RECENT_KEY);
              search.setRecentSearches([]);
            }}
            onBulkOpen={() => search.setBulkOpen(true)}
            onManualOpen={() => search.openManual(search.query)}
            inputRef={search.inputRef}
            onEnter={() => {
              search.setRecentSearches(recordRecent(search.query));
              submit({
                query: search.query,
                manual: submitted ? submission?.manual : undefined,
              });
            }}
            discoveredCount={search.discoveredProducts.length}
          />

          <Tools s={grouped} edit={() => setParts(true)} />
          <details open={!search.query.trim()}>
            <summary>Catalog filters and sorting</summary>
            <SearchFilters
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
              categories={search.categories}
              selectedCategory={search.selectedCategory}
              onSelectCategory={search.setSelectedCategory}
              brands={search.brands}
              selectedBrand={search.selectedBrand}
              onSelectBrand={search.setSelectedBrand}
              catalogSort={search.catalogSort}
              onCatalogSort={search.setCatalogSort}
              resultCount={search.sortedResults.length}
              query={search.query}
            />
          </details>
          {notice && <p>{notice}</p>}
          {search.query.trim() &&
            grouped.groups.map((g) => (
              <GroupCard
                key={g.id}
                g={g}
                s={grouped}
                onAdded={() => navigate("/watchlist")}
              >
                {g.kind === "catalog" && (
                  <SearchResults
                    {...resultProps}
                    query=""
                    results={[g.product]}
                  />
                )}
              </GroupCard>
            ))}
          <SearchResults
            {...resultProps}
            results={search.query.trim() ? [] : search.sortedResults}
            grouped={grouped.loading || grouped.groups.length > 0}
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
  );
}
