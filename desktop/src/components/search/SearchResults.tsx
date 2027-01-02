import { ChevronRight, Heart, Loader2, Wand2 } from "lucide-react";
import { formatPrice } from "@shared/currency";
import type { GroupedSearch } from "../../../../hooks/use-grouped-search";
import type { CatalogItem, ProductGroup } from "../../../../lib/grouped-search";
import { groupSummary } from "../../../../lib/group-summary";
import type { TagDefinition } from "../../../../lib/types";
import { GroupCard, Link } from "./ProductGroup";
import type { StoreAction } from "@/components/search/use-store-action";
import { CatalogPhoto } from "./CatalogPhoto";
import { useComparisonOptional } from "@/components/compare/comparison-context";
import { comparisonItemFromGroup } from "../../../../lib/product-comparison";

type CatalogProps = {
  s: GroupedSearch;
  trackedIds: Set<string>;
  pendingTags: Record<string, string[]>;
  tagDefinitions: Record<string, TagDefinition>;
  onOpen: (productId: string) => void;
  onAdd: (product: CatalogItem) => void;
  onAssignTags: (productId: string) => void;
};

function CatalogCard({
  g,
  single,
  s,
  trackedIds,
  pendingTags,
  tagDefinitions,
  onOpen,
  onAdd,
  onAssignTags,
}: CatalogProps & {
  g: Extract<ProductGroup, { kind: "catalog" }>;
  single: boolean;
}) {
  const comparison = useComparisonOptional();
  const compared = !!comparison && comparison.selectedIds.has(g.id);
  const { product, id } = g;
  const open = !!s.expanded[id];
  const wide = open || single;
  const saved = trackedIds.has(id);
  const tags = (pendingTags[id] ?? []).flatMap((t) =>
    tagDefinitions[t] ? [tagDefinitions[t].name] : [],
  );
  const info = groupSummary(g, s);
  if (info.kind !== "catalog") return null;
  const { rows } = info;
  const first = rows[0];
  const currency = s.home.displayCurrency || "USD";
  const state = s.cache[id];
  return (
    <article
      className={`min-w-0 [overflow-wrap:anywhere] ${wide ? "col-span-full" : ""}`}
    >
      <div
        className={
          wide ? "grid gap-4 md:grid-cols-2 items-center" : "space-y-3"
        }
      >
        <div className="relative">
          <button
            className={`flex w-full items-center justify-center p-5 rounded-3xl bg-gray-100 hover:bg-gray-200 ${wide ? "h-60 lg:h-72" : "aspect-square"}`}
            aria-label={`Open ${product.name}`}
            onClick={() => onOpen(id)}
          >
            <CatalogPhoto product={product} />
          </button>
          <button
            aria-label={
              saved
                ? `Open saved ${product.name}`
                : `Add ${product.name} to watchlist`
            }
            onClick={() => (saved ? onOpen(id) : onAdd(product))}
            className={`absolute top-2 right-2 p-2.5 rounded-full bg-white shadow-sm hover:shadow-md ${saved ? "text-brand-600" : "text-gray-700"}`}
          >
            <Heart size={20} fill={saved ? "currentColor" : "none"} />
          </button>
        </div>
        <div className="space-y-1">
          <p className="text-xs text-gray-600 dark:text-gray-300">
            {product.brand} · {product.category}
          </p>
          <h3
            className={wide ? "font-bold text-xl" : "font-semibold text-base"}
          >
            {product.modelNumber || product.name}
          </h3>
          {product.name !== `${product.brand} ${product.modelNumber}` &&
            product.name !== product.modelNumber && (
              <p className="text-sm">{product.name}</p>
            )}
          {first && Number.isFinite(first.total) ? (
            <>
              <p className="text-lg font-bold">
                Est. {formatPrice(first.total, currency)} {currency}
              </p>
              <p className="text-xs">
                With shipping ·{" "}
                {s.home.includeImportEstimate
                  ? "Import estimate enabled"
                  : "Excludes import charges"}
              </p>
            </>
          ) : first ? (
            <>
              <p className="text-lg font-bold">
                {Number.isFinite(first.item)
                  ? `From ${formatPrice(first.item, currency)} ${currency}`
                  : first.title}
              </p>
              <p className="text-xs">
                Before shipping
                {s.home.shipToCountry && " · No delivery estimate"}
              </p>
            </>
          ) : (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {state === "loading"
                ? "Checking recent prices…"
                : state === "error"
                  ? "Prices unavailable"
                  : "No recent price"}
            </p>
          )}
          <button
            aria-expanded={open}
            aria-label={`${open ? "Hide" : "Compare"} offers for ${product.modelNumber}`}
            onClick={() => s.expand(id)}
            className={`inline-flex items-center justify-center min-h-10 text-sm font-semibold ${wide ? "w-full bg-brand-600 hover:bg-brand-700 text-white rounded-full mt-3" : "text-brand-600 dark:text-brand-300 hover:underline"}`}
          >
            {open
              ? "Hide offers"
              : rows.length
                ? `Compare ${rows.length} seller${rows.length === 1 ? "" : "s"}`
                : "Check distributor prices"}
            <ChevronRight size={16} className={open ? "rotate-90" : ""} />
          </button>
          {comparison && (
            <button
              type="button"
              className="inline-flex items-center justify-center min-h-10 text-sm font-semibold text-brand-600 dark:text-brand-300 hover:underline"
              aria-label={
                compared
                  ? `Remove ${product.name} from comparison`
                  : `Compare ${product.name}`
              }
              onClick={() => {
                const item = comparisonItemFromGroup(g, {
                  home: s.home,
                  budget: s.budget,
                  costs: s.costs,
                  code: s.code,
                });
                if (item) void comparison.toggle(item);
              }}
            >
              {compared ? "Remove from compare" : "Compare"}
            </button>
          )}
          {!saved && Object.keys(tagDefinitions).length > 0 && (
            <button
              className="block text-xs underline py-2"
              onClick={() => onAssignTags(id)}
            >
              {tags.length ? tags.join(", ") : "Assign tags"}
            </button>
          )}
        </div>
      </div>
      {open && (
        <section
          aria-label={`Sellers for ${product.modelNumber}`}
          className="mt-4 rounded-2xl p-4 bg-gray-100 dark:bg-gray-800 space-y-3 text-sm"
        >
          <h4 className="font-semibold">
            Compare sellers · {product.modelNumber}
          </h4>
          {state === "error" ? (
            <p>Prices unavailable. Close and reopen to retry.</p>
          ) : (
            state !== "loading" &&
            !rows.length && (
              <p>
                No recent in-stock prices. Open the product to check sellers.
              </p>
            )
          )}
          {rows.map((row) => (
            <div
              key={row.url}
              className="border-t border-gray-200 dark:border-gray-700 pt-3"
            >
              <Link url={row.url}>{row.title}</Link>
              <p className="font-semibold">{row.detail}</p>
              <p className="text-xs text-gray-600 dark:text-gray-300">
                {row.extra}
              </p>
            </div>
          ))}
        </section>
      )}
    </article>
  );
}

export function SearchResults({
  query,
  discovering,
  discoverError,
  onDiscover,
  onAdded,
  storeAction,
  ...catalog
}: CatalogProps & {
  storeAction: StoreAction;
  query: string;
  discovering: boolean;
  discoverError: { title: string; message: string; retry: boolean } | null;
  onDiscover: () => void;
  onAdded: () => void;
}) {
  const { s } = catalog;
  const count = s.groups.filter((g) => g.kind === "catalog").length;
  return (
    <div className="space-y-4">
      {count > 0 && (
        <h2 className="text-xl font-bold">
          {count} model{count === 1 ? "" : "s"}
        </h2>
      )}
      <div
        aria-label="Search results"
        role="region"
        className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-x-5 gap-y-7"
      >
        {s.groups.map((g) =>
          g.kind === "catalog" ? (
            <CatalogCard key={g.id} g={g} single={count === 1} {...catalog} />
          ) : (
            <GroupCard
              key={g.id}
              g={g}
              s={s}
              onAdded={onAdded}
              storeAction={storeAction}
            />
          ),
        )}
      </div>
      {!s.loading && !s.groups.length && (
        <div className="text-center py-8">
          <p>{s.emptyMessage?.title ?? "No products found."}</p>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {s.emptyMessage?.detail ??
              "Try searching for RTX 4090, Pi 5, CRS326, or AirPods Max"}
          </p>
        </div>
      )}
      {query.trim() && (
        <div className="pt-4">
          {discovering ? (
            <p role="status">
              <Loader2 className="inline animate-spin" /> Discovering...
            </p>
          ) : (
            <button
              onClick={onDiscover}
              className="w-full inline-flex items-center justify-center gap-2 p-4 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300 text-sm font-medium"
              aria-label="Discover with AI"
            >
              <Wand2 size={20} /> Discover with AI
            </button>
          )}
          {discoverError && (
            <div
              role="alert"
              className="mt-4 mx-auto max-w-md p-3 rounded-lg text-red-700 dark:text-red-300"
            >
              <p className="font-semibold">{discoverError.title}</p>
              <p>{discoverError.message}</p>
              {discoverError.retry && (
                <button
                  onClick={onDiscover}
                  className="mt-2 px-3 py-1 rounded-lg bg-red-600 text-white"
                >
                  Retry
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
