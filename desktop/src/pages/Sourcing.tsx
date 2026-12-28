import { useState } from "react";
import { PackageSearch } from "lucide-react";
import { Link } from "react-router";
import {
  describeSourcingSpread,
  type SourcingLine,
} from "../../../lib/reseller";
import { formatEstimate } from "../../../lib/estimate-format";
import type { Product } from "../../../lib/types";
import { EmptyState } from "../components/EmptyState";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { useSourcing } from "../hooks/use-sourcing";

function money(amount: number | null, currency: string): string {
  return amount == null ? "—" : formatEstimate(amount, currency);
}

function parsePositive(raw: string): number | null {
  const n = Number.parseFloat(raw.trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

function LineRow({
  line,
  product,
  saving,
  onSave,
}: {
  line: SourcingLine;
  product: Product | undefined;
  saving: boolean;
  onSave: (input: {
    quantity: number | null;
    targetSellPrice: number | null;
  }) => void;
}) {
  // Quantity comes from the product (not the computed line, whose default is 1)
  // so an untouched row stays blank instead of writing a quantity of 1.
  const [qty, setQty] = useState(
    product?.quantity != null ? String(product.quantity) : "",
  );
  const [sell, setSell] = useState(
    line.sellUnit != null ? String(Math.round(line.sellUnit * 100) / 100) : "",
  );
  const negative = line.marginUnit != null && line.marginUnit < 0;
  const inputClass =
    "rounded-md border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 px-2 py-1 text-sm";

  return (
    <tr className="border-t border-gray-100 dark:border-gray-700/60">
      <td className="py-2 pr-3 font-medium">{line.productName}{line.via ? ` · via ${line.via}` : ""}</td>
      <td className="py-2 pr-2">
        <input
          aria-label={`Quantity for ${line.productName}`}
          inputMode="numeric"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          className={`w-16 ${inputClass}`}
        />
      </td>
      <td className="py-2 pr-2 whitespace-nowrap text-gray-600 dark:text-gray-300">
        {money(line.buyUnit, line.currency)}
      </td>
      <td className="py-2 pr-2">
        <input
          aria-label={`Sell price for ${line.productName}`}
          inputMode="decimal"
          value={sell}
          onChange={(e) => setSell(e.target.value)}
          className={`w-24 ${inputClass}`}
        />
      </td>
      <td
        className={`py-2 pr-2 whitespace-nowrap font-medium ${
          negative
            ? "text-red-600 dark:text-red-400"
            : "text-emerald-600 dark:text-emerald-400"
        }`}
      >
        {money(line.marginUnit, line.currency)}
      </td>
      <td className="py-2 pr-2 whitespace-nowrap">
        {money(line.marginTotal, line.currency)}
      </td>
      <td className="py-2 pr-2 whitespace-nowrap text-gray-600 dark:text-gray-300">
        {describeSourcingSpread(line)}
      </td>
      <td className="py-2">
        <button
          type="button"
          disabled={saving}
          onClick={() =>
            onSave({
              quantity: parsePositive(qty),
              targetSellPrice: parsePositive(sell),
            })
          }
          className="rounded-md bg-brand-600 px-3 py-1 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save"}
        </button>
      </td>
    </tr>
  );
}

export function Sourcing() {
  const { products, destination, summary, loadError, loaded, savingId, saveSourcing } =
    useSourcing();

  if (loadError) {
    return (
      <div className="p-6 text-sm text-red-600 dark:text-red-400">
        {loadError}
      </div>
    );
  }
  if (!loaded) {
    return <LoadingSpinner size="large" label="Loading sourcing sheet..." />;
  }

  const header = (
    <header>
      <h1 className="text-2xl font-semibold">Sourcing sheet</h1>
      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
        Buy and sell margins for your watchlist, using the cheapest landed cost
        per part.
      </p>
    </header>
  );

  if (!destination) {
    return (
      <div className="p-4 lg:p-6 space-y-4">
        {header}
        <section className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
          <h2 className="text-sm font-semibold mb-3">Set where you ship to</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
            We need a destination country to estimate landed costs and margins.
          </p>
          <Link
            to="/settings"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700"
          >
            Open settings
          </Link>
        </section>
      </div>
    );
  }

  if (!summary || summary.lines.length === 0) {
    return (
      <div className="p-4 lg:p-6 space-y-4">
        {header}
        <EmptyState
          icon={<PackageSearch className="w-6 h-6" />}
          title="Nothing to source yet"
          description="Add parts to your watchlist and their buy and sell margins will appear here."
          action={{ label: "Find parts", to: "/search" }}
        />
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 space-y-4">
      {header}

      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
          <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Total outlay
          </p>
          <p className="mt-1 text-xl font-semibold">
            {formatEstimate(summary.totalOutlay, summary.currency)}
          </p>
        </section>
        <section className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
          <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Total margin
          </p>
          <p className="mt-1 text-xl font-semibold">
            {money(summary.totalMargin, summary.currency)}
          </p>
        </section>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-3">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
            <tr>
              <th className="pb-2 pr-3 font-medium">Product</th>
              <th className="pb-2 pr-2 font-medium">Qty</th>
              <th className="pb-2 pr-2 font-medium">Buy / unit</th>
              <th className="pb-2 pr-2 font-medium">Sell / unit</th>
              <th className="pb-2 pr-2 font-medium">Margin / unit</th>
              <th className="pb-2 pr-2 font-medium">Margin total</th>
              <th className="pb-2 pr-2 font-medium">Spread</th>
              <th className="pb-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {summary.lines.map((line) => {
              const product = products?.find((p) => p.id === line.productId);
              return (
                <LineRow
                  key={`${line.productId}:${product?.quantity ?? ""}:${line.sellUnit ?? ""}`}
                  line={line}
                  product={product}
                  saving={savingId === line.productId}
                  onSave={(input) => void saveSourcing(line.productId, input)}
                />
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-gray-500 dark:text-gray-400">
        Sell prices are stored on the product. Margins use the cheapest landed
        cost per unit and the quantity above.
      </p>
    </div>
  );
}
