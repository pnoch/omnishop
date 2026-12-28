import type { ReactNode } from "react";
import { ClipboardList } from "lucide-react";
import { Link } from "react-router";
import {
  describeBuildOrder,
  type BuildOrderPlan,
  type BuildOrderStore,
} from "../../../lib/build-order";
import { formatEstimate } from "../../../lib/estimate-format";
import { EmptyState } from "../components/EmptyState";
import { LoadingSpinner } from "../components/LoadingSpinner";
import { useBuildOrder } from "../hooks/use-build-order";

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
      <h2 className="text-sm font-semibold mb-3">{title}</h2>
      {children}
    </section>
  );
}

function PlanRow({ plan, label }: { plan: BuildOrderPlan; label: string }) {
  return (
    <div>
      <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
      <p className="text-sm mt-1">
        {formatEstimate(plan.itemsTotal, plan.currency)} +{" "}
        {formatEstimate(plan.shippingTotal, plan.currency)} ={" "}
        <span className="font-semibold text-gray-900 dark:text-gray-100">
          {formatEstimate(plan.total, plan.currency)}
        </span>
      </p>
    </div>
  );
}

function StoreCard({
  store,
  currency,
}: {
  store: BuildOrderStore;
  currency: string;
}) {
  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium">{store.distributorName}</h3>
        <span className="text-sm font-semibold">
          {formatEstimate(store.total, currency)}
        </span>
      </div>
      <ul className="mt-2 space-y-1">
        {store.items.map((item) => (
          <li
            key={item.productId}
            className="flex justify-between gap-3 text-xs"
          >
            <span className="truncate text-gray-500 dark:text-gray-400">
              {item.productName}
            </span>
            <span className="shrink-0">{formatEstimate(item.itemCost, currency)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-gray-400">
        {formatEstimate(store.itemsTotal, currency)} +{" "}
        {formatEstimate(store.shipping, currency)} shipping
      </p>
    </div>
  );
}

export function BuildOrder() {
  const { products, active, destination, comparison, loadError, loaded } =
    useBuildOrder();

  if (loadError) {
    return (
      <div className="p-6 text-sm text-red-600 dark:text-red-400">
        {loadError}
      </div>
    );
  }
  if (!loaded) {
    return <LoadingSpinner size="large" label="Planning your order..." />;
  }

  const header = (
    <header>
      <h1 className="text-2xl font-semibold">Plan order</h1>
      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
        Group your watchlist into the cheapest stores, with estimated shipping
        and duties.
      </p>
    </header>
  );

  if (!destination) {
    return (
      <div className="p-4 lg:p-6 space-y-4">
        {header}
        <Card title="Set where you ship to">
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
            We need a destination country to estimate shipping and duties for
            your watchlist.
          </p>
          <Link
            to="/settings"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700"
          >
            Open settings
          </Link>
        </Card>
      </div>
    );
  }

  if (active.length === 0) {
    return (
      <div className="p-4 lg:p-6 space-y-4">
        {header}
        <EmptyState
          icon={<ClipboardList className="w-6 h-6" />}
          title="Nothing to plan yet"
          description="Add parts to your watchlist and we will group them into the cheapest order."
          action={{ label: "Find parts", to: "/search" }}
        />
      </div>
    );
  }

  const acquired = (products?.length ?? 0) - active.length;

  return (
    <div className="p-4 lg:p-6 space-y-4">
      {header}

      {acquired > 0 && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {acquired} part{acquired === 1 ? "" : "s"} already acquired
        </p>
      )}

      {!comparison ? null : (
        <>
          <Card title="Cheapest single order">
            {comparison.singleStore ? (
              <PlanRow
                plan={comparison.singleStore}
                label={`${comparison.singleStore.stores[0]!.distributorName} · ${comparison.singleStore.stores[0]!.items.length} items`}
              />
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                No single store has everything
              </p>
            )}
          </Card>

          <Card title="Cheapest split">
            <PlanRow
              plan={comparison.split}
              label={`${comparison.split.stores.length} ${
                comparison.split.stores.length === 1 ? "store" : "stores"
              }`}
            />
          </Card>

          <Card title="Verdict">
            <p className="text-sm">{describeBuildOrder(comparison)}</p>
          </Card>

          <div className="space-y-2">
            <h2 className="text-base font-semibold">Per-store breakdown</h2>
            {comparison.split.stores.map((store) => (
              <StoreCard
                key={`${store.distributorId}:${store.via ?? "direct"}`}
                store={store}
                currency={comparison.split.currency}
              />
            ))}
          </div>

          {comparison.split.unassigned.length > 0 && (
            <Card title="Unassigned parts">
              <ul className="space-y-1">
                {comparison.split.unassigned.map((id) => (
                  <li
                    key={id}
                    className="text-sm text-gray-500 dark:text-gray-400"
                  >
                    {products?.find((p) => p.id === id)?.name ?? id}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
