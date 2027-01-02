import { formatPrice } from "@shared/currency";
import type { ComparisonItem } from "../../../../lib/product-comparison";
import { externalLinkHandler } from "../../lib/open-external";

function Attribute({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <div className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {label}
      </div>
      <div className="text-sm">{value}</div>
    </div>
  );
}

export function ComparisonItemsView({
  items,
  message,
  onRemove,
  onClear,
  onBack,
}: {
  items: ComparisonItem[];
  message?: string;
  onRemove: (id: string) => void;
  onClear: () => void;
  onBack: () => void;
}) {
  const delivered = items
    .map((item) => ({
      item,
      total: item.deliveredTotal,
      currency: item.displayCurrency,
    }))
    .filter(
      (
        row,
      ): row is {
        item: ComparisonItem;
        total: number;
        currency: string;
      } =>
        row.total !== null &&
        Number.isFinite(row.total) &&
        row.item.deliveredLabel.includes(row.item.displayCurrency),
    )
    .sort((a, b) => a.total - b.total);
  const lowest = delivered[0];
  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          className="min-h-11 underline"
          onClick={onBack}
          aria-label="Back from comparison"
        >
          ‹ Back
        </button>
        <h1 className="text-2xl font-bold">Compare products</h1>
        {items.length > 0 ? (
          <button
            type="button"
            className="min-h-11 underline"
            onClick={onClear}
            aria-label="Clear comparison"
          >
            Clear
          </button>
        ) : (
          <span className="w-12" />
        )}
      </div>
      {message && (
        <p role="status" className="text-sm text-gray-500 dark:text-gray-400">
          {message}
        </p>
      )}
      {items.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <p className="font-semibold">No products to compare yet</p>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Add products with the Compare button in search results or your saved
            watchlist.
          </p>
        </div>
      ) : (
        <>
          {lowest && (
            <p className="text-sm font-semibold">
              Lowest delivered estimate:{" "}
              {formatPrice(lowest.total, lowest.currency)} {lowest.currency} ·{" "}
              {lowest.item.title}
            </p>
          )}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4 items-start">
            {items.map((item) => {
              const isLowest = lowest?.item.id === item.id;
              return (
                <article
                  key={item.id}
                  className={`rounded-2xl border p-4 space-y-3 min-w-0 [overflow-wrap:anywhere] ${
                    isLowest
                      ? "border-brand-500 ring-1 ring-brand-500"
                      : "border-gray-200 dark:border-gray-700"
                  }`}
                >
                  {isLowest && (
                    <p className="text-xs font-bold text-brand-600 dark:text-brand-300">
                      Lowest delivered estimate
                    </p>
                  )}
                  {item.url ? (
                    <a
                      href={item.url}
                      onClick={externalLinkHandler(item.url)}
                      className="block font-semibold underline"
                    >
                      {item.title} ↗
                    </a>
                  ) : (
                    <p className="font-semibold">{item.title}</p>
                  )}
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {item.subtitle}
                  </p>
                  <Attribute label="Price" value={item.priceLabel} />
                  <Attribute label="Delivered" value={item.deliveredLabel} />
                  <Attribute label="Shipping" value={item.shippingLabel} />
                  <Attribute
                    label="Availability"
                    value={item.availabilityLabel}
                  />
                  <Attribute label="Source" value={item.source} />
                  <Attribute
                    label="Condition"
                    value={item.condition ?? "Not reported"}
                  />
                  <Attribute
                    label="Seller country"
                    value={item.country ?? "Unknown"}
                  />
                  <Attribute
                    label="Estimate context"
                    value={`${item.displayCurrency}${item.destination ? ` to ${item.destination}` : " · destination not set"}`}
                  />
                  {item.evidence && (
                    <Attribute label="Evidence" value={item.evidence} />
                  )}
                  <button
                    type="button"
                    className="rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2 text-sm font-medium"
                    aria-label={`Remove ${item.title} from comparison`}
                    onClick={() => onRemove(item.id)}
                  >
                    Remove
                  </button>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
