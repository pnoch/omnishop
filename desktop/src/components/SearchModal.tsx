import { useEffect, useRef } from "react";
import { Search, Upload, PenLine } from "lucide-react";
import { useNavigate } from "react-router";
import { SearchFilters } from "./search/SearchFilters";
import { Modal } from "./Modal";
import { useCatalogSearch } from "../hooks/use-catalog-search";
import { RECENT_KEY, recordRecent } from "./search-chrome";
import { TagPickerDialog } from "./search/TagPickerDialog";
import { BulkImportDialog } from "./search/BulkImportDialog";
import { SearchModalResults } from "./search/SearchModalResults";
import { SearchModalManualAddDialog } from "./search/SearchModalManualAddDialog";

export function SearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const {
    query,
    setQuery,
    recentSearches,
    setRecentSearches,
    discoveredProducts,
    availableCategories,
    categories,
    availableBrands,
    searchTagIds,
    setSearchTagIds,
    searchTagMode,
    setSearchTagMode,
    tagCounts,
    brands,
    selectedCategory,
    setSelectedCategory,
    selectedBrand,
    setSelectedBrand,
    catalogSort,
    setCatalogSort,
    sortedResults,
    trackedIds,
    pendingTags,
    tagDefinitions,
    discovering,
    discoverError,
    toast,
    inputRef,
    bulkOpen,
    setBulkOpen,
    bulkText,
    setBulkText,
    bulkPreview,
    bulkNew,
    bulkImporting,
    handleBulkImport,
    manualOpen,
    closeManualModal,
    manualTimedOut,
    manualRetrying,
    manualProgress,
    manualName,
    setManualName,
    manualModel,
    setManualModel,
    manualBrand,
    setManualBrand,
    manualCategory,
    setManualCategory,
    manualDescription,
    setManualDescription,
    manualDiscovering,
    handleManualAdd,
    handleManualRetry,
    openManual,
    tagPickerFor,
    setTagPickerFor,
    newTagName,
    setNewTagName,
    toggleTag,
    clearTags,
    handleCreateTag,
    handleAdd,
    handleDiscover,
  } = useCatalogSearch({
    reloadKey: open,
    focusOnLoad: false,
    onDiscovered: () => onClose(),
  });

  // Reset only on the closed→open transition. Running on every `open` render
  // (or after an unrelated re-render) could clear a query the user had already
  // typed, which also made the discovery tests flaky.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (justOpened) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 50);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <>
      <Modal open={open} onClose={onClose} title="Search Products">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <button
            onClick={() => setBulkOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium hover:bg-gray-50 dark:hover:bg-gray-700"
            aria-label="Bulk import"
          >
            <Upload className="w-4 h-4" /> Bulk Import
          </button>
          <button
            onClick={() => openManual("")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs font-medium hover:bg-gray-50 dark:hover:bg-gray-700"
            aria-label="Manual add"
          >
            <PenLine className="w-4 h-4" /> Manual Add
          </button>
          <button
            className="rounded-full bg-brand-600 text-white px-3 py-2 text-xs font-semibold ml-auto"
            onClick={() => {
              if (query.trim()) setRecentSearches(recordRecent(query));
              onClose();
              navigate(
                `/search?${new URLSearchParams({ q: query, focus: "1" })}`,
              );
            }}
          >
            Open full search
          </button>
        </div>
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-gray-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && query.trim())
                setRecentSearches(recordRecent(query));
            }}
            className="w-full pl-10 pr-4 py-3 rounded-full bg-gray-100 dark:bg-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-brand-600"
            placeholder="Search by name, model, or brand..."
            aria-label="Search products by name, model, or brand"
          />
        </div>
        {query.length === 0 && recentSearches.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3 items-center">
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Recent:
            </span>
            {recentSearches.map((q) => (
              <button
                key={q}
                onClick={() => setQuery(q)}
                className="px-2.5 py-1 rounded-full bg-gray-100 dark:bg-gray-700 text-xs hover:bg-gray-200 dark:hover:bg-gray-600"
              >
                {q}
              </button>
            ))}
            <button
              onClick={() => {
                localStorage.removeItem(RECENT_KEY);
                setRecentSearches([]);
              }}
              className="text-xs text-gray-500 dark:text-gray-400 hover:text-gray-600 ml-1"
            >
              Clear
            </button>
          </div>
        )}
        {discoveredProducts.length > 0 && (
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">
            {discoveredProducts.length} discovered products included · up to 50
          </p>
        )}
        <div className="flex flex-col gap-2 mb-3">
          <SearchFilters
            categories={availableCategories}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            brands={availableBrands}
            selectedBrand={selectedBrand}
            onSelectBrand={setSelectedBrand}
            catalogSort={catalogSort}
            onCatalogSort={setCatalogSort}
            tagDefinitions={tagDefinitions}
            tagCounts={tagCounts}
            searchTagIds={searchTagIds}
            searchTagMode={searchTagMode}
            onChangeTagMode={setSearchTagMode}
            onClearTags={() => setSearchTagIds([])}
            onToggleTag={(id) =>
              setSearchTagIds((ids) =>
                ids.includes(id) ? ids.filter((t) => t !== id) : [...ids, id],
              )
            }
          />
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400 mb-2">
          {sortedResults.length} result{sortedResults.length !== 1 ? "s" : ""}
        </div>
        <SearchModalResults
          results={sortedResults}
          trackedIds={trackedIds}
          pendingTags={pendingTags}
          tagDefinitions={tagDefinitions}
          query={query}
          discovering={discovering}
          discoverError={discoverError}
          onAssignTags={setTagPickerFor}
          onAdd={handleAdd}
          onOpen={(id) => {
            onClose();
            navigate(`/product/${id}`);
          }}
          onDiscover={() => void handleDiscover()}
        />
        {toast && (
          <div
            className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] rounded-lg bg-gray-900 text-white px-4 py-2 text-sm font-medium shadow-lg"
            role="alert"
          >
            {toast}
          </div>
        )}
      </Modal>

      <TagPickerDialog
        open={tagPickerFor !== null}
        productId={tagPickerFor}
        tagDefinitions={tagDefinitions}
        pendingTags={pendingTags}
        newTagName={newTagName}
        onNewTagName={setNewTagName}
        onToggleTag={toggleTag}
        onCreateTag={() => void handleCreateTag()}
        onClear={clearTags}
        onClose={() => setTagPickerFor(null)}
      />

      <BulkImportDialog
        open={bulkOpen}
        text={bulkText}
        onTextChange={setBulkText}
        matchedCount={bulkPreview.matched.length}
        unmatched={bulkPreview.unmatched}
        newCount={bulkNew.length}
        importing={bulkImporting}
        onImport={handleBulkImport}
        onClose={() => setBulkOpen(false)}
      />

      <SearchModalManualAddDialog
        open={manualOpen}
        onClose={closeManualModal}
        manualTimedOut={manualTimedOut}
        manualRetrying={manualRetrying}
        manualProgress={manualProgress}
        manualName={manualName}
        onManualName={setManualName}
        manualModel={manualModel}
        onManualModel={setManualModel}
        manualBrand={manualBrand}
        onManualBrand={setManualBrand}
        manualCategory={manualCategory}
        onManualCategory={setManualCategory}
        manualDescription={manualDescription}
        onManualDescription={setManualDescription}
        manualDiscovering={manualDiscovering}
        brands={brands}
        categories={categories}
        onManualAdd={() => void handleManualAdd()}
        onManualRetry={() => void handleManualRetry()}
      />
    </>
  );
}
