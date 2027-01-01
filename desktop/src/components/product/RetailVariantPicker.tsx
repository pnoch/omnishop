import { useRetailVariants } from "../../../../hooks/use-retail-variants";
import type { Product } from "../../../../lib/types";
import { createTRPCClient } from "../../lib/trpc";
import { formatPrice } from "@shared/currency";

const button =
  "rounded-full border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm";

export function RetailVariantPicker({
  product,
  onTrack,
}: {
  product: Product;
  onTrack: (product: Product) => void;
}) {
  const picker = useRetailVariants(product, (modelNumber, url) =>
    createTRPCClient().products.storeOptions.query({
      modelNumber,
      ...(url ? { url } : {}),
    }),
  );
  if (!product.id.startsWith("retail-") || !picker.available) return null;
  const sameAsCurrent = picker.selectedProduct?.id === product.id;
  return (
    <section className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 space-y-2 text-sm">
      <button
        className={button}
        aria-expanded={picker.open}
        aria-label={`Choose variant for ${product.name}`}
        onClick={() => void picker.toggle()}
      >
        {picker.open ? "Hide variants" : "Choose variant"}
      </button>
      <p className="text-gray-500 dark:text-gray-400">
        {product.retailVariant
          ? `Tracking ${product.retailVariant.title}`
          : "Compare exact options and track one as its own product."}
      </p>
      {picker.open && (
        <div className="space-y-2">
          {picker.loading && <p>Loading variants…</p>}
          {picker.error && <p role="alert">{picker.error}</p>}
          {picker.options?.variants.map((row) => {
            const selected = row.id === picker.selectedId;
            const currency =
              row.currency ??
              picker.options?.currency ??
              product.listings?.[0]?.currency ??
              "USD";
            return (
              <button
                key={row.id}
                aria-pressed={selected}
                aria-label={`${selected ? "Selected variant" : "Select variant"} ${row.title}, ${formatPrice(row.price, currency)} ${currency}, ${row.available ? "in stock" : "sold out"}`}
                onClick={() => picker.select(row.id)}
                className={`block w-full min-w-0 rounded-lg border px-3 py-2 text-left ${
                  selected
                    ? "border-blue-600 dark:border-blue-400"
                    : "border-gray-200 dark:border-gray-700"
                }`}
              >
                <span className="block font-medium break-words">
                  {row.title}
                  {row.sku ? ` · ${row.sku}` : ""}
                </span>
                <span className="block text-xs text-gray-500 dark:text-gray-400">
                  {formatPrice(row.price, currency)} {currency} ·{" "}
                  {row.available ? "In stock" : "Sold out"}
                </span>
              </button>
            );
          })}
          {picker.selectedProduct && (
            <button
              className={button}
              disabled={sameAsCurrent}
              aria-label={
                sameAsCurrent
                  ? "Current variant"
                  : `Track variant ${picker.variant?.title ?? ""}`
              }
              onClick={() => onTrack(picker.selectedProduct!)}
            >
              {sameAsCurrent ? "Current variant" : "Track this variant"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
