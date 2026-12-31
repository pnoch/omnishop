import { ArrowLeft } from "lucide-react";
import { DISTRIBUTORS } from "@shared/distributors";
import { formatPrice } from "@shared/currency";
import { getDisplayPrice } from "../../../../lib/currency";
import { pickImageSourceUrls } from "../../../../lib/product-stock";
import type { BestDeal } from "../../../../lib/best-deal";
import type { DistributorListing, Product } from "../../../../lib/types";
import { ProductImage } from "../ProductImage";
import { StockBadge } from "../StockBadge";

type HeaderConversion = {
  price: number;
  currency: string;
  converted: number;
  rate: number | null;
};

export function ProductHeader({
  product,
  bestDeal,
  bestDistributor,
  headerConversion,
  displayCurrency,
  visibleListings,
  best,
  onBack,
  onEdit,
}: {
  product: Product;
  bestDeal: BestDeal | null;
  bestDistributor: { paymentMethods?: string[] } | null | undefined;
  headerConversion: HeaderConversion | null;
  displayCurrency: string;
  visibleListings: DistributorListing[];
  best: { price: number; currency: string } | null;
  onBack: () => void;
  onEdit: () => void;
}) {
  const displayBest = best
    ? { ...best, orderable: true }
    : getDisplayPrice(visibleListings, displayCurrency);
  return (
    <>
      <button
        onClick={onBack}
        className="inline-flex min-h-6 items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
        aria-label="Go back"
      >
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      {/* Product Header */}
      <div className="flex flex-col items-start gap-5 rounded-3xl bg-white p-5 shadow-sm sm:flex-row dark:bg-gray-800">
        <div className="grid w-full shrink-0 place-items-center rounded-2xl bg-gray-50 py-3 sm:w-48 dark:bg-gray-900">
          <ProductImage
            productId={product.id}
            storeImage={product.imageUrl}
            sourceUrls={pickImageSourceUrls(product.listings)}
            size={156}
          />
        </div>
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <h1 className="text-2xl font-bold tracking-tight">{product.name}</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {product.brand} · {product.category} ·{" "}
            {product.id.startsWith("retail-")
              ? product.retailVariant
                ? `Exact variant · ${product.retailVariant.title}`
                : "Starting price across variants"
              : product.modelNumber}
          </p>
          {/* Mobile's DetailHeader shows the product region (best deal's region,
              else the first listing's). */}
          {(() => {
            const region =
              (bestDeal
                ? DISTRIBUTORS.find((d) => d.id === bestDeal.distributorId)?.region
                : undefined) ??
              (product.listings?.[0]
                ? DISTRIBUTORS.find((d) => d.id === product.listings[0].distributorId)?.region
                : undefined);
            return region ? (
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{region}</p>
            ) : null;
          })()}
          {/* Mobile's DetailHeader shows an In Stock badge when a best deal
              exists (a best deal is always in-stock). */}
          {bestDeal && (
            <div className="mt-2">
              <StockBadge status="in_stock" />
            </div>
          )}
          {product.description && (
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              {product.description}
            </p>
          )}
          {headerConversion && (
            <>
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                {formatPrice(headerConversion.price, headerConversion.currency)} ≈ {formatPrice(headerConversion.converted, displayCurrency)}
              </p>
              {headerConversion.rate !== null ? (
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  1 {headerConversion.currency} = {headerConversion.rate.toFixed(4)} {displayCurrency}
                </p>
              ) : null}
            </>
          )}
          {bestDistributor?.paymentMethods && bestDistributor.paymentMethods.length > 0 && (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {bestDistributor.paymentMethods.join(" · ")}
            </p>
          )}
        </div>
        <button
          onClick={onEdit}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors shrink-0"
          aria-label="Edit product"
        >
          Edit
        </button>
      </div>

      {/* Stats row — mobile's ProductInfoCard shows Distributors / In Stock /
          Best Price; desktop only had the Best Price card. */}
      <div className="grid grid-cols-2 gap-4 rounded-2xl bg-gray-100 p-4 sm:grid-cols-[2fr_1fr_1fr] dark:bg-gray-800">
        <div>
          <p className="text-xs text-gray-600 dark:text-gray-300">Distributors</p>
          <p className="text-xl font-bold">{visibleListings.length}</p>
        </div>
        <div>
          <p className="text-xs text-gray-600 dark:text-gray-300">In Stock</p>
          <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {visibleListings.filter((l) => l.stockStatus === "in_stock").length}
          </p>
        </div>
        <div className="order-first col-span-2 sm:col-span-1">
          <p className="text-xs text-gray-600 dark:text-gray-300">
            {displayBest?.orderable
              ? "Best Price · Before shipping"
              : "Lowest listed price · Before shipping"}
          </p>
          <p className="text-xl font-bold text-brand-700 dark:text-brand-300">
            {displayBest
              ? formatPrice(displayBest.price, displayBest.currency)
              : "Price unavailable"}
          </p>
        </div>
      </div>
    </>
  );
}
