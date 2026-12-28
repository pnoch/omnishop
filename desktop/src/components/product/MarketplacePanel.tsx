import { useState } from "react";
import { formatPrice } from "@shared/currency";
import {
  marketplaceBrandName,
  marketplaceCurrency,
  marketplaceShortName,
  parseManualPrice,
} from "../../../../lib/marketplace";
import type { Product } from "../../../../lib/types";
import { externalLinkHandler } from "../../lib/open-external";
import { storage } from "../../storage";

/**
 * Desktop counterpart of the mobile marketplace card. Session connections and
 * on-device price checks need the mobile webview, so this panel only shows the
 * synced listing and maintains the manual price — which is the part that keeps
 * the product useful on desktop.
 */
export function MarketplacePanel({
  product,
  onUpdated,
  onSaved,
}: {
  product: Product;
  onUpdated: () => Promise<unknown> | void;
  onSaved?: () => void;
}) {
  const [price, setPrice] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const marketplace = product.marketplace;
  if (!marketplace) return null;

  const brand = marketplaceBrandName(marketplace.platform);
  const shortName = marketplaceShortName(marketplace.platform);
  const currency = marketplaceCurrency(marketplace.platform);
  const listing = product.listings[0];
  const valid = parseManualPrice(price) !== null;

  const save = async () => {
    if (saving || !valid) return;
    setSaving(true);
    setError(null);
    try {
      await storage.updateManualMarketplacePrice(product.id, price);
      setPrice("");
      await onUpdated();
      // The reload can remount this panel, so the confirmation is the page's
      // toast (which lives above the product state), not a local message.
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't update the price");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">{shortName}</h2>
        <span className="rounded-full bg-amber-50 dark:bg-amber-900/30 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-amber-700 dark:text-amber-300">
          {marketplace.monitoringStatus.replace("_", " ")}
        </span>
      </div>

      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-gray-500 dark:text-gray-400">Variant</dt>
          <dd>{marketplace.variant}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500 dark:text-gray-400">Seller</dt>
          <dd>{marketplace.seller}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-500 dark:text-gray-400">
            Manual price
          </dt>
          <dd>
            {listing
              ? formatPrice(listing.price, listing.currency)
              : "Not entered"}
          </dd>
        </div>
        {listing && (
          <div>
            <dt className="text-xs text-gray-500 dark:text-gray-400">
              Entered
            </dt>
            <dd>
              {new Date(listing.lastChecked).toLocaleString()} ·{" "}
              {listing.priceHistory.length} records
            </dd>
          </div>
        )}
      </dl>

      <p className="text-xs text-gray-500 dark:text-gray-400">
        {brand === "RRR"
          ? "RRR prices are manual. Confirm VAT, shipping and fitment on RRR before ordering; automatic price alerts are unavailable."
          : `${brand} prices are not verified automatically here. Update the manual price below; session connections and on-device checks are managed in the mobile app.`}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label={`Updated manual ${currency} price`}
          placeholder={`New manual price (${currency})`}
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="w-44 rounded-md border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 px-2 py-1 text-sm"
        />
        <button
          type="button"
          disabled={saving || !valid}
          onClick={() => void save()}
          className="rounded-md bg-brand-600 px-3 py-1 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save manual price"}
        </button>
        <a
          href={marketplace.canonicalUrl}
          onClick={externalLinkHandler(marketplace.canonicalUrl)}
          className="text-xs font-medium text-brand-600 dark:text-brand-300 hover:underline"
        >
          Visit {brand} product
        </a>
      </div>

      {error && (
        <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
      )}
    </section>
  );
}
