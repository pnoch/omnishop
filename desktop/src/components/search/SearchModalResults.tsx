import { Heart, Loader2, Wand2 } from "lucide-react";
import type { TagDefinition } from "../../../../lib/types";
import { CatalogPhoto } from "./CatalogPhoto";
import type { CatalogItem as SearchProduct } from "../../../../lib/grouped-search";

export function SearchModalResults({
  results,
  trackedIds,
  pendingTags,
  tagDefinitions,
  query,
  discovering,
  discoverError,
  onAssignTags,
  onAdd,
  onOpen,
  onDiscover,
}: {
  results: SearchProduct[];
  trackedIds: Set<string>;
  pendingTags: Record<string, string[]>;
  tagDefinitions: Record<string, TagDefinition>;
  query: string;
  discovering: boolean;
  discoverError: { title: string; message: string; retry: boolean } | null;
  onAssignTags: (productId: string) => void;
  onAdd: (product: SearchProduct) => void;
  onOpen: (id: string) => void;
  onDiscover: () => void;
}) {
  return (
    <div className="space-y-2 max-h-96 overflow-y-auto">
      {results.map((product) => {
        const isTracked = trackedIds.has(product.id);
        const pending = pendingTags[product.id] ?? [];
        return (
          <div
            key={product.id}
            className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 hover:shadow-sm hover:scale-[1.01] transition-all duration-200"
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                aria-label={`Open ${product.name}`}
                onClick={() => onOpen(product.id)}
                className="bg-gray-100 shrink-0 rounded-xl size-14 flex items-center justify-center p-1"
              >
                <CatalogPhoto product={product} compact />
              </button>
              <div className="min-w-0 flex-1">
                <div className="font-medium text-sm truncate">
                  {product.name}
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
                  {product.brand} · {product.category} · {product.modelNumber}
                </div>
                {Object.keys(tagDefinitions).length > 0 && !isTracked && (
                  <button
                    onClick={() => onAssignTags(product.id)}
                    className="mt-1 text-xs text-brand-600 hover:underline"
                  >
                    {pending.length
                      ? `${pending.length} tag${pending.length !== 1 ? "s" : ""} selected`
                      : "Assign tags"}
                  </button>
                )}
                {pending.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {pending.map((tid) => {
                      const def = tagDefinitions[tid];
                      if (!def) return null;
                      return (
                        <span
                          key={tid}
                          className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold text-white"
                          style={{ backgroundColor: def.color }}
                        >
                          {def.name}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={() => (isTracked ? onOpen(product.id) : onAdd(product))}
              className="p-2 rounded-full text-brand-600 dark:text-brand-300 shrink-0 ml-2"
              aria-label={
                isTracked
                  ? `Open saved ${product.name}`
                  : `Add ${product.name} to watchlist`
              }
            >
              <Heart size={20} fill={isTracked ? "currentColor" : "none"} />
            </button>
          </div>
        );
      })}
      {results.length === 0 && (
        <div className="text-center py-8">
          <p className="text-gray-500 dark:text-gray-400 text-sm">
            No products found.
          </p>
          {query.trim().length > 0 && !discovering && (
            <button
              onClick={onDiscover}
              className="mt-4 flex items-center justify-center gap-2 w-full px-4 py-3 rounded-lg border border-brand-500/30 bg-brand-500/10 text-brand-600 dark:text-brand-300 font-medium text-sm hover:bg-brand-500/20 transition-colors duration-200 cursor-pointer"
              aria-label="Discover product with AI"
            >
              <Wand2 className="w-5 h-5" />
              Discover with AI
            </button>
          )}
          {discoverError && (
            <div
              role="alert"
              className="mt-4 p-3 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 text-left"
            >
              <p className="text-sm font-semibold text-red-700 dark:text-red-300">
                {discoverError.title}
              </p>
              <p className="text-sm text-red-600 dark:text-red-400 mt-1">
                {discoverError.message}
              </p>
              {discoverError.retry && (
                <button
                  onClick={onDiscover}
                  className="mt-2 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                >
                  Retry
                </button>
              )}
            </div>
          )}
          {discovering && (
            <div className="mt-4 flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 text-brand-500 animate-spin" />
              <p className="text-gray-500 dark:text-gray-400 text-sm">
                Discovering product...
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
