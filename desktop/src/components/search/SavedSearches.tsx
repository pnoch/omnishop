import {
  savedSearchLabel,
  type SavedSearch,
} from "../../../../lib/saved-searches";

export function SavedSearches({
  searches,
  message,
  onSelect,
  onRemove,
}: {
  searches: SavedSearch[];
  message?: string;
  onSelect: (search: SavedSearch) => void;
  onRemove: (id: string) => void;
}) {
  if (searches.length === 0 && !message) return null;
  return (
    <div
      className="flex flex-wrap items-center gap-2 text-sm"
      aria-label="Saved searches"
    >
      {searches.length > 0 && (
        <span className="text-xs text-gray-500 dark:text-gray-400">
          Saved searches
        </span>
      )}
      {searches.map((saved) => {
        const label = savedSearchLabel(saved);
        return (
          <span
            key={saved.id}
            className="inline-flex items-center border border-gray-200 dark:border-gray-700 rounded-lg"
          >
            <button
              type="button"
              className="px-2 py-1 underline max-w-64 truncate"
              aria-label={`Run saved search ${label}`}
              onClick={() => onSelect(saved)}
            >
              {label}
            </button>
            <button
              type="button"
              className="px-2 py-1"
              aria-label={`Remove saved search ${label}`}
              onClick={() => onRemove(saved.id)}
            >
              ×
            </button>
          </span>
        );
      })}
      {!!message && (
        <span role="status" className="text-xs text-gray-500 dark:text-gray-400">
          {message}
        </span>
      )}
    </div>
  );
}
