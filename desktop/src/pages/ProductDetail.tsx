import { useState, useMemo, useRef, useEffect } from "react";
import {
  deliveryFilters,
  billedWeight,
  dimensionFields,
  dimensionLabels,
  emptyDimensions,
  parcelKey,
  validForwarders,
  type DeliveryFilter,
} from "../../../lib/delivery-routes";
import { storage } from "../storage";
import { getDistributorById } from "@shared/distributors";
import { useParams, useNavigate } from "react-router";
import { useToast } from "../hooks/use-toast";
import { getAllRegions } from "../../../lib/region-filter";
import type { DistributorListing, Product } from "../../../lib/types";
import {
  canAddToWatchlist,
  shouldEnforceFreeLimits,
} from "../../../lib/pro-features";
import { useEntitlements } from "@/hooks/use-entitlements";
import { isAcquired } from "../../../lib/acquired";
import { DistributorTable } from "../components/product/DistributorTable";
import { DistributorTargets } from "../components/product/DistributorTargets";
import { ProductHeader } from "../components/product/ProductHeader";
import { RetailVariantPicker } from "../components/product/RetailVariantPicker";
import { ProductNoteCard } from "../components/product/ProductNoteCard";
import { MarketplacePanel } from "../components/product/MarketplacePanel";
import { BestDistributorCard } from "../components/product/BestDistributorCard";
import { ProductInsightCards } from "../components/product/ProductInsightCards";
import { ProductActions } from "../components/product/ProductActions";
import { PriceHistorySection } from "../components/product/PriceHistorySection";
import { useProductAlerts } from "../hooks/use-product-alerts";
import { useProductReminders } from "../hooks/use-product-reminders";
import { useProductNote } from "../hooks/use-product-note";
import { useProductEdit } from "../hooks/use-product-edit";
import { useProductSharing } from "../hooks/use-product-sharing";
import { useProductDetailData } from "../hooks/use-product-detail-data";
import { useProductDerived } from "../hooks/use-product-derived";
import {
  ProductDetailSkeleton,
  UntrackedProductCard,
  ProductNotFound,
} from "../components/product/ProductDetailStates";
import { ProductDetailModals } from "../components/product/ProductDetailModals";
// Lazy: the chart is only needed on this screen, so it is split into its own
// chunk instead of loading on every route.

export function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isPro } = useEntitlements();
  const { toast, showToast } = useToast();
  const {
    product,
    loading,
    isTracked,
    addingToWatchlist,
    displayCurrency,
    shippingRegion,
    deliverySettings,
    setDeliverySettings,
    regionFilter,
    setRegionFilter,
    insight,
    insightLoading,
    loadError,
    livePriceLoading,
    stockWatches,
    setStockWatches,
    alerts,
    setAlerts,
    lastRefreshedAt,
    findingPrices,
    loadProduct,
    handleFindPrices,
    handleAddToWatchlist,
    handleToggleAcquired,
  } = useProductDetailData({ id, showToast });
  const regions = useMemo(() => getAllRegions(), []);
  const [deliveryFilter, setDeliveryFilter] = useState<DeliveryFilter>("all");
  const summaryRef = useRef<HTMLDivElement>(null);
  const [historyFor, setHistoryFor] = useState<DistributorListing | null>(null);
  const viewedId = product?.id;
  useEffect(()=>{
    if(viewedId && viewedId===id)void storage.recordRecentProduct(viewedId).catch(()=>{});
  },[viewedId,id]);

  const {
    visibleListings,
    destination,
    best,
    bestListing,
    bestDistributor,
    bestDeal,
    priceVsAvg,
    dealScore,
    headerConversion,
    trendSignal,
    isLowestEver,
  } = useProductDerived({
    product,
    deliverySettings,
    deliveryFilter,
    regionFilter,
    displayCurrency,
    shippingRegion,
  });

  const alertState = useProductAlerts({
    product,
    bestListing,
    defaultCurrency: displayCurrency,
    setAlerts,
    showToast,
  });
  const { openSetAlert, handleQuickAlert, openPerListingAlert } = alertState;

  const reminderState = useProductReminders({
    product,
    bestListing,
    bestDistributor,
    stockWatches,
    setStockWatches,
    showToast,
  });
  const {
    handleRemindMe,
    handleWatchRestock,
    openReminderFor,
    handleToggleListingWatch,
  } = reminderState;

  const {
    note,
    draftNote,
    setDraftNote,
    editingNote,
    noteError,
    startEditNote,
    cancelEditNote,
    handleSaveNote,
  } = useProductNote(product, showToast);

  const editState = useProductEdit(product, loadProduct, showToast);
  const { openEdit } = editState;

  const { handleShare, handleExportCsv, handleCopyLink, handleSaveImage } =
    useProductSharing({
      product,
      visibleListings,
      displayCurrency,
      summaryRef,
      showToast,
    });
  if (loading) return <ProductDetailSkeleton />;

  if (product && !isTracked) {
    return (
      <UntrackedProductCard
        product={product}
        listings={product.listings ?? []}
        addingToWatchlist={addingToWatchlist}
        findingPrices={findingPrices}
        onAdd={() => void handleAddToWatchlist()}
        onFindPrices={() => void handleFindPrices()}
        onBack={() => navigate(-1)}
      />
    );
  }

  if (!product) {
    return (
      <ProductNotFound
        loadError={loadError}
        onBack={() => navigate(-1)}
        onRetry={() => void loadProduct()}
      />
    );
  }

  const handleTrackVariant = async (variant: Product) => {
    if (variant.id === product.id) return;
    const list = await storage.getWatchlist();
    if (list.some((item) => item.id === variant.id)) {
      navigate(`/product/${variant.id}`);
      return;
    }
    if (shouldEnforceFreeLimits() && !canAddToWatchlist(list.length, isPro)) {
      showToast("Watchlist limit reached. Remove a product to track another variant.");
      return;
    }
    if (await storage.addToWatchlist(variant))
      showToast("Variant added to watchlist");
    navigate(`/product/${variant.id}`);
  };

  const savedParcel =
    destination?.parcelEstimates?.[parcelKey(destination, product.id)];
  return (
    <div className="mx-auto p-4 sm:p-6 space-y-5 max-w-5xl">
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 bg-gray-900 dark:bg-gray-700 text-white text-sm px-4 py-2 rounded-lg shadow-lg z-[60] animate-fadeIn"
        >
          {toast}
        </div>
      )}
      <div ref={summaryRef} className="space-y-6">
        <ProductHeader
          product={product}
          bestDeal={bestDeal}
          bestDistributor={bestDistributor}
          headerConversion={headerConversion}
          displayCurrency={displayCurrency}
          visibleListings={visibleListings}
          best={best}
          onBack={() => navigate(-1)}
          onEdit={openEdit}
        />

        <ProductNoteCard
          note={note}
          draftNote={draftNote}
          onDraftChange={setDraftNote}
          editingNote={editingNote}
          onStartEdit={startEditNote}
          onCancel={cancelEditNote}
          onSave={handleSaveNote}
          error={noteError}
        />

        {product.marketplace && (
          <MarketplacePanel
            product={product}
            onUpdated={() => loadProduct()}
            onSaved={() => showToast("Marketplace price updated")}
          />
        )}

        <BestDistributorCard
          productName={product.name}
          best={best}
          bestListing={bestListing}
          bestDistributor={bestDistributor}
          trendSignal={trendSignal}
          isLowestEver={isLowestEver}
          livePriceLoading={livePriceLoading}
          onQuickAlert={() => void handleQuickAlert()}
        />
      </div>

      {product.id.startsWith("retail-") && (
        <RetailVariantPicker
          key={product.id}
          product={product}
          onTrack={(variant) => void handleTrackVariant(variant)}
        />
      )}

      <ProductInsightCards
        dealScore={dealScore}
        priceVsAvg={priceVsAvg}
        insight={insight}
        insightLoading={insightLoading}
        displayCurrency={displayCurrency}
      />

      <ProductActions
        productId={product.id}
        isAcquired={isAcquired(product)}
        loading={loading}
        lastRefreshedAt={
          lastRefreshedAt ? new Date(lastRefreshedAt).toISOString() : null
        }
        onSetAlert={openSetAlert}
        onRemind={handleRemindMe}
        onWatchRestock={handleWatchRestock}
        onToggleAcquired={() => void handleToggleAcquired()}
        onShare={handleShare}
        onExportCsv={handleExportCsv}
        onCopyLink={handleCopyLink}
        onSaveImage={handleSaveImage}
        onRefresh={() => void loadProduct()}
      />

      <PriceHistorySection
        history={bestListing?.priceHistory ?? []}
        displayCurrency={displayCurrency}
      />

      {destination && (
        <div className="flex flex-wrap gap-2 mb-3">
          {(["all", "direct", "forwarding"] as const).map((key) => (
            <button
              key={key}
              aria-pressed={key === deliveryFilter}
              aria-label={`Delivery: ${deliveryFilters[key]}`}
              className="rounded-lg border px-3 py-2 text-sm aria-pressed:font-bold aria-pressed:border-brand-500"
              onClick={() => setDeliveryFilter(key)}
            >
              {deliveryFilters[key]}
            </button>
          ))}
        </div>
      )}
      {destination && !!product.listings?.length && (
        <form
          key={parcelKey(destination, product.id)}
          className="flex flex-wrap items-end gap-3 mb-4 text-sm"
          onSubmit={async (event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const quotes: Record<string, string> = {};
            for (const f of validForwarders(
              destination.countryCode,
              destination.forwarders,
            ))
              quotes[f.country] = String(data.get(f.country) ?? "");
            const sellerQuotes: Record<string, string> = {};
            data.forEach((value, key) => {
              if (key.startsWith("seller:") && value)
                sellerQuotes[key.slice(7)] = String(value);
            });
            const field = (name: string) => String(data.get(name) ?? "");
            const dimensions = {
              length: field("length"),
              width: field("width"),
              height: field("height"),
              divisor: field("divisor"),
            };
            const parcel = {
              dimensions,
              deliveredTarget: field("deliveredTarget"),
              sellerQuotes,
              weight: String(data.get("weight") ?? ""),
              quotes,
            };
            if (
              (dimensions.length || dimensions.width || dimensions.height) &&
              !billedWeight(parcel)
            ) {
              showToast(
                "Enter actual weight, three dimensions and a positive divisor",
              );
              return;
            }
            try {
              const current = await storage.getSettings();
              const saved = await storage.updateSettings({
                parcelEstimates: {
                  ...current.parcelEstimates,
                  [parcelKey(destination, product.id)]: parcel,
                },
              });
              setDeliverySettings(saved);
              showToast("Parcel saved for comparisons and order planning");
            } catch {
              showToast("Could not save parcel");
            }
          }}
        >
          <details className="w-full">
            <summary>
              Seller shipping ({destination.currency}). Leave blank for
              estimates, enter 0 for free shipping.
            </summary>
            {(product.listings ?? []).map((listing) => {
              const store = getDistributorById(listing.distributorId);
              if (!store) return null;
              const countries = [
                destination.countryCode,
                ...validForwarders(
                  destination.countryCode,
                  destination.forwarders,
                ).map((f) => f.country),
              ];
              return countries.map((code) => {
                if (
                  (store.shipsOnlyTo && !store.shipsOnlyTo.includes(code)) ||
                  (code !== destination.countryCode &&
                    store.forwardingProhibited)
                )
                  return null;
                const key = `${store.id}:${code}`;
                return (
                  <label className="flex items-center gap-3 my-2" key={key}>
                    {store.name} to {code}
                    <input
                      aria-label={`Seller shipping for ${store.name} to ${code}`}
                      type="number"
                      min="0"
                      step="any"
                      name={`seller:${key}`}
                      className="border rounded p-2 w-32 bg-transparent"
                      defaultValue={
                        destination.parcelEstimates?.[
                          parcelKey(destination, product.id)
                        ]?.sellerQuotes?.[key]
                      }
                    />
                  </label>
                );
              });
            })}
          </details>
          <details className="w-full">
            <summary>
              Box size (optional). Use the higher of actual and volumetric
              weight.
            </summary>
            <div className="flex flex-wrap gap-3">
              {dimensionFields.map((key) => (
                <label key={key}>
                  {dimensionLabels[key]}
                  <input
                    className="block border rounded p-2 w-32 bg-transparent"
                    type="number"
                    name={key}
                    aria-label={dimensionLabels[key]}
                    step="any"
                    min="0.001"
                    defaultValue={
                      savedParcel?.dimensions?.[key] ?? emptyDimensions[key]
                    }
                  />
                </label>
              ))}
            </div>
          </details>
          <label>
            Delivered price alert ({destination.currency})
            <input
              className="block border rounded p-2 w-32 bg-transparent"
              name="deliveredTarget"
              aria-label="Delivered price alert"
              type="number"
              step="any"
              min="0.001"
              defaultValue={savedParcel?.deliveredTarget}
            />
          </label>
          <p className="w-full text-xs">
            Local price checks use all in-stock routes. Enable price
            notifications. Up to one alert per UTC day. Clear and save to
            disable.
          </p>
          <label>
            Weight (kg)
            <input
              className="block border rounded p-2 w-32 bg-transparent"
              name="weight"
              aria-label="Weight (kg)"
              type="number"
              min="0.001"
              step="any"
              defaultValue={
                destination.parcelEstimates?.[
                  parcelKey(destination, product.id)
                ]?.weight
              }
            />
          </label>
          {validForwarders(destination.countryCode, destination.forwarders).map(
            (f) => (
              <label key={f.country}>
                {f.country} quote ({destination.currency})
                <input
                  className="block border rounded p-2 w-32 bg-transparent"
                  name={f.country}
                  aria-label={`${f.country} quote (${destination.currency})`}
                  type="number"
                  min="0"
                  step="any"
                  defaultValue={
                    destination.parcelEstimates?.[
                      parcelKey(destination, product.id)
                    ]?.quotes?.[f.country]
                  }
                />
              </label>
            ),
          )}
          <button className="px-4 py-2 rounded border" type="submit">
            Save and compare
          </button>
        </form>
      )}
      <DistributorTable
        onResetDelivery={() => setDeliveryFilter("all")}
        destination={destination}
        productId={product.id}
        productListingsCount={(product.listings ?? []).length}
        visibleListings={visibleListings}
        regions={regions}
        regionFilter={regionFilter}
        onRegionChange={setRegionFilter}
        bestDeal={bestDeal}
        shippingRegion={destination?.countryCode ?? shippingRegion}
        bestListing={bestListing ?? null}
        displayCurrency={displayCurrency}
        stockWatches={stockWatches}
        onToggleListingWatch={handleToggleListingWatch}
        onShowHistory={setHistoryFor}
        onSetAlert={openPerListingAlert}
        onSetReminder={openReminderFor}
        onFindPrices={handleFindPrices}
        findingPrices={findingPrices}
      />

      <DistributorTargets
        productId={product.id}
        listings={product.listings ?? []}
        alerts={alerts}
        onSetTarget={openPerListingAlert}
      />

      <ProductDetailModals
        product={product}
        visibleListings={visibleListings}
        historyFor={historyFor}
        setHistoryFor={setHistoryFor}
        displayCurrency={displayCurrency}
        edit={editState}
        alert={alertState}
        reminder={reminderState}
      />
    </div>
  );
}
