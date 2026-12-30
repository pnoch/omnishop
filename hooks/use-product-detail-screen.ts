import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { useSettings } from "@/lib/settings-provider";
import { useLiveProduct } from "@/hooks/use-live-prices";
import {
  cachedOffersToListings,
  mergeListingsByDistributor,
} from "@/lib/live-prices";
import { fetchCachedOffers } from "@/lib/price-source";
import { isServerConfigured } from "@/constants/oauth";
import { useProductDetailData } from "@/hooks/use-product-detail-data";
import { useProductAlerts } from "@/hooks/use-product-alerts";
import { useProductReminders } from "@/hooks/use-product-reminders";
import { useProductSharing } from "@/hooks/use-product-sharing";
import {
  addToWatchlist,
  updateProductAcquired,
  updateProductListings,
} from "@/lib/storage";
import { isAcquired } from "@/lib/acquired";
import {
  hasIncompleteDiscovery as productHasIncompleteDiscovery,
  rediscoverProduct,
} from "@/lib/manual-add";
import { discoverListings } from "@/lib/listing-discovery";
import { computeAvailability } from "@/lib/availability";
import { computePriceVsAverage } from "@/lib/price-average";
import { computeDealScore } from "@/lib/deal-score";
import { bestDeliveryDeal, findBestDeal } from "@/lib/best-deal";
import { selectBestListing } from "@/lib/currency";
import {
  filterDelivery,
  parcelKey,
  type DeliveryFilter,
} from "@/lib/delivery-routes";
import type { DistributorListing, ParcelEstimate } from "@/lib/types";
import { resolveDestination, landedCostOptions } from "@/lib/destination";
import { showAlert } from "@/lib/alert";
import { getAllRegions, filterListingsByRegion } from "@/lib/region-filter";
import { useToast } from "@/components/ui/toast";
import { LOG_ERROR } from "@shared/log";

export function useProductDetailScreen() {
  const insets = useSafeAreaInsets();
  const { id: rawId, distributor } = useLocalSearchParams<{
    id: string;
    distributor?: string;
  }>();
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const highlightDistributorId = Array.isArray(distributor)
    ? distributor[0]
    : distributor;
  const { showToast } = useToast();
  const { settings, loading: settingsLoading, updateSetting } = useSettings();
  const {
    product,
    isTracked,
    listings: trackedListings,
    loaded,
    refresh,
    reloadSeed,
  } = useLiveProduct(id ?? "", { allowCatalog: true });
  const [findingPrices, setFindingPrices] = useState(false);
  const [findingProgress, setFindingProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [preview, setPreview] = useState<{
    productId: string;
    listings: DistributorListing[];
  } | null>(null);
  const productId = product?.id;
  const productModelNumber = product?.modelNumber;
  const completedDistributorIds = product?.discovery?.completedDistributorIds;
  const previewListings = useMemo(
    () =>
      !isTracked && preview && preview.productId === productId
        ? preview.listings
        : [],
    [isTracked, preview, productId],
  );
  const listings = useMemo(
    () =>
      isTracked
        ? trackedListings
        : mergeListingsByDistributor(trackedListings, previewListings),
    [isTracked, trackedListings, previewListings],
  );
  const lastUpdatedAt = useMemo(() => {
    let max = 0;
    for (const listing of listings) {
      const checkedAt = Date.parse(listing.lastChecked);
      if (checkedAt > max) max = checkedAt;
    }
    return max || null;
  }, [listings]);

  useEffect(() => {
    if (!loaded || !product || isTracked || product.marketplace) return;
    let active = true;
    void fetchCachedOffers(product.id)
      .then((offers) => {
        if (!active) return;
        setPreview((current) => {
          const previous =
            current?.productId === product.id ? current.listings : [];
          return {
            productId: product.id,
            listings: mergeListingsByDistributor(
              previous,
              cachedOffersToListings(offers, product.id),
            ),
          };
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [loaded, product, isTracked]);
  const hasIncompleteDiscovery = useMemo(
    () => (product ? productHasIncompleteDiscovery(product) : false),
    [product],
  );

  const handleFindPrices = useCallback(async () => {
    if (
      !productModelNumber ||
      findingPrices ||
      product?.marketplace ||
      (!isTracked && !productId)
    )
      return;
    setFindingPrices(true);
    setFindingProgress(null);
    const previewProductId = productId ?? "";
    const pendingPreview = new Map<string, DistributorListing>();
    const publishPreview = () => {
      if (isTracked || !previewProductId || pendingPreview.size === 0) return;
      const next = [...pendingPreview.values()];
      setPreview((current) => ({
        productId: previewProductId,
        listings: mergeListingsByDistributor(
          current?.productId === previewProductId ? current.listings : [],
          next,
        ),
      }));
    };
    const addPreview = (next: DistributorListing[]) => {
      if (isTracked || next.length === 0) return;
      const merged = mergeListingsByDistributor(
        [...pendingPreview.values()],
        next,
      );
      pendingPreview.clear();
      for (const listing of merged) pendingPreview.set(listing.distributorId, listing);
      publishPreview();
    };
    const pollCached = async () => {
      if (isTracked || !isServerConfigured() || !previewProductId) return;
      const offers = await fetchCachedOffers(previewProductId).catch(() => []);
      if (offers.length)
        addPreview(cachedOffersToListings(offers, previewProductId));
    };
    try {
      if (isTracked) {
        const { discovered, timedOut } = await rediscoverProduct({
          storage: { updateProductListings },
          discover: discoverListings,
          productId: productId ?? "",
          modelNumber: productModelNumber,
          completedDistributorIds,
          onProgress: (done, total) => setFindingProgress({ done, total }),
          onSaved: reloadSeed,
        });
        await refresh();
        if (discovered > 0) {
          showAlert(
            "Prices found",
            `Found prices at ${discovered} distributor${discovered === 1 ? "" : "s"}.`,
          );
        } else if (timedOut) {
          showAlert(
            "Search timed out",
            "The distributor search took too long. Try again.",
          );
        } else {
          showAlert(
            "No prices found",
            "No matching prices came back. Try again later.",
          );
        }
        return;
      }
      let pollTimer: ReturnType<typeof setInterval> | undefined;
      if (isServerConfigured()) {
        void pollCached();
        pollTimer = setInterval(() => void pollCached(), 2500);
      }
      let timedOut = false;
      try {
        ({ timedOut } = await rediscoverProduct({
          storage: {
            updateProductListings: async (_pid, next) => addPreview(next),
          },
          discover: discoverListings,
          productId: previewProductId,
          modelNumber: productModelNumber,
          completedDistributorIds,
          onProgress: (done, total) => setFindingProgress({ done, total }),
        }));
      } finally {
        if (pollTimer) clearInterval(pollTimer);
      }
      await pollCached();
      if (pendingPreview.size === 0 && isServerConfigured()) {
        for (let i = 0; i < 5 && pendingPreview.size === 0; i++) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          await pollCached();
        }
      }
      const found = pendingPreview.size;
      if (found > 0) {
        showAlert(
          "Prices found",
          `Found prices at ${found} distributor${found === 1 ? "" : "s"}.`,
        );
      } else if (timedOut) {
        showAlert(
          "Search timed out",
          "The distributor search took too long. Try again.",
        );
      } else if (isServerConfigured()) {
        showAlert(
          "Still checking distributors",
          "Distributor checks are still running in the background. Tap Find prices again in a moment.",
        );
      } else {
        showAlert(
          "No prices found",
          "No matching prices came back. Try again later.",
        );
      }
    } catch (e) {
      LOG_ERROR("[Product] price discovery failed", e);
      showAlert("Couldn't find prices", "Please try again later.");
    } finally {
      setFindingPrices(false);
      setFindingProgress(null);
    }
  }, [
    isTracked,
    productId,
    productModelNumber,
    product?.marketplace,
    completedDistributorIds,
    findingPrices,
    refresh,
    reloadSeed,
  ]);

  const displayCurrency = settings.displayCurrency;
  const shippingRegion = settings.shippingRegion;
  const shipToCountry = settings.shipToCountry ?? null;
  const taxExempt = settings.taxExempt === true;
  const includeImportEstimate = settings.includeImportEstimate === true;
  const [regionFilter, setRegionFilter] = useState<string>("all");
  const regions = useMemo(() => getAllRegions(), []);
  const scrollY = useState(() => new Animated.Value(0))[0];
  const stickyOpacity = scrollY.interpolate({
    inputRange: [80, 140],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const shareScale = useState(() => new Animated.Value(1))[0];
  const [editingProduct, setEditingProduct] = useState(false);
  const [addingToWatchlist, setAddingToWatchlist] = useState(false);

  const [deliveryFilter, setDeliveryFilter] = useState<DeliveryFilter>("all");
  const [draft, setDraft] = useState<{
    key: string;
    parcel: ParcelEstimate;
  } | null>(null);
  const destination = useMemo(() => {
    const home = resolveDestination(
      settings.shipToCountry,
      settings.displayCurrency,
      settings,
    );
    if (!home) return null;
    const key = parcelKey(home, productId ?? "");
    return {
      ...home,
      deliveryFilter,
      parcelEstimates:
        draft?.key === key
          ? { ...home.parcelEstimates, [key]: draft.parcel }
          : home.parcelEstimates,
    };
  }, [settings, deliveryFilter, productId, draft]);
  const parcelId = destination ? parcelKey(destination, productId ?? "") : "";
  const landedOptions = useMemo(
    () =>
      landedCostOptions(taxExempt, includeImportEstimate, product?.category),
    [taxExempt, includeImportEstimate, product?.category],
  );
  const sortedListings = useMemo(
    () =>
      [...listings].sort((a, b) => {
        const order: Record<string, number> = {
          in_stock: 0,
          back_order: 1,
          out_of_stock: 2,
          unknown: 3,
        };
        return (order[a.stockStatus] ?? 3) - (order[b.stockStatus] ?? 3);
      }),
    [listings],
  );
  const visibleListings = useMemo(
    () =>
      filterDelivery(
        regionFilter === "all"
          ? sortedListings
          : filterListingsByRegion(sortedListings, regionFilter),
        destination,
      ),
    [sortedListings, regionFilter, destination],
  );
  const bestDeal = useMemo(() => {
    if (destination)
      return bestDeliveryDeal(
        visibleListings,
        destination,
        landedOptions,
        productId,
      );
    if (!shippingRegion || !displayCurrency) return null;
    return findBestDeal(visibleListings, shippingRegion, displayCurrency);
  }, [
    visibleListings,
    destination,
    landedOptions,
    productId,
    shippingRegion,
    displayCurrency,
  ]);
  const effectiveCurrency = displayCurrency ?? "USD";
  const effectiveShippingRegion = shippingRegion ?? "Asia-Pacific";
  const isSettingsLoaded = !settingsLoading;
  const bestInStockListing = useMemo(
    () =>
      selectBestListing(visibleListings, {
        currency: effectiveCurrency,
        stock: "in_stock",
      })?.listing ?? null,
    [visibleListings, effectiveCurrency],
  );
  const isOutOfStock = useMemo(
    () =>
      selectBestListing(listings, {
        currency: effectiveCurrency,
        stock: "in_stock",
      }) == null,
    [listings, effectiveCurrency],
  );

  const detailData = useProductDetailData({
    id: id ?? "",
    product,
    isOutOfStock,
    effectiveCurrency,
  });

  const alertState = useProductAlerts({
    id: id ?? "",
    product,
    listings,
    visibleListings,
    displayCurrency: effectiveCurrency,
    setAlerts: detailData.setAlerts,
    showToast,
  });

  const shareRef = useRef<React.ComponentRef<typeof View>>(null);

  const reminders = useProductReminders({
    id: id ?? "",
    product,
    listings,
    stockWatches: detailData.stockWatches,
    setStockWatches: detailData.setStockWatches,
    showToast,
  });

  const { handleShare, handleExportCsv } = useProductSharing({
    id: id ?? "",
    product,
    listings,
    sortedListings,
    displayCurrency: effectiveCurrency,
    shareRef,
    shareScale,
    showToast,
  });

  const handleToggleAcquired = useCallback(async () => {
    if (!product) return;
    try {
      await updateProductAcquired(
        product.id,
        isAcquired(product) ? null : new Date().toISOString(),
      );
      await refresh();
    } catch {
      showAlert("Couldn't update", "Please try again.");
    }
  }, [product, refresh]);

  const handleAddToWatchlist = useCallback(async () => {
    if (!product || addingToWatchlist) return;
    setAddingToWatchlist(true);
    try {
      await addToWatchlist({
        ...product,
        addedAt: new Date().toISOString(),
        isWatched: true,
        listings,
        tags: product.tags ?? [],
      });
      if (Platform.OS !== "web")
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast("Added to watchlist", "success");
      await refresh();
    } catch {
      showAlert("Couldn't add", "Please try again.");
    } finally {
      setAddingToWatchlist(false);
    }
  }, [product, addingToWatchlist, listings, refresh, showToast]);

  const priceVsAvg = useMemo(
    () => computePriceVsAverage(listings, effectiveCurrency),
    [listings, effectiveCurrency],
  );
  const availability = useMemo(() => computeAvailability(listings), [listings]);
  const dealScore = useMemo(
    () => computeDealScore(listings, effectiveCurrency),
    [listings, effectiveCurrency],
  );
  const reminderTarget = useMemo(
    () =>
      bestInStockListing ??
      sortedListings.find((l) => l.stockStatus !== "out_of_stock") ??
      sortedListings[0] ??
      null,
    [bestInStockListing, sortedListings],
  );

  const handleSelectCountry = useCallback(
    (code: string) => {
      void updateSetting("shipToCountry", code);
      setDeliveryFilter("all");
    },
    [updateSetting],
  );

  const handleToggleTaxExempt = useCallback(
    (value: boolean) => {
      if (Platform.OS !== "web")
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      void updateSetting("taxExempt", value);
    },
    [updateSetting],
  );

  const handleToggleImportEstimate = useCallback(
    (value: boolean) => {
      if (Platform.OS !== "web")
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      void updateSetting("includeImportEstimate", value);
    },
    [updateSetting],
  );

  return {
    insets,
    id,
    highlightDistributorId,
    product,
    isTracked,
    listings,
    loaded,
    lastUpdatedAt,
    refresh,
    findingPrices,
    findingProgress,
    hasIncompleteDiscovery,
    handleFindPrices,
    displayCurrency,
    effectiveCurrency,
    effectiveShippingRegion,
    shippingRegion,
    shipToCountry,
    setDeliveryFilter,
    parcel: destination?.parcelEstimates?.[parcelId],
    editParcel: (parcel: ParcelEstimate) => setDraft({ key: parcelId, parcel }),
    saveParcel: (parcel: ParcelEstimate) =>
      updateSetting("parcelEstimates", {
        ...settings.parcelEstimates,
        [parcelId]: parcel,
      }),
    forwarders: shipToCountry
      ? settings.forwardersByDestination?.[shipToCountry]
      : undefined,
    taxExempt,
    includeImportEstimate,
    regionFilter,
    setRegionFilter,
    regions,
    scrollY,
    stickyOpacity,
    shareScale,
    shareRef,
    editingProduct,
    setEditingProduct,
    addingToWatchlist,
    destination,
    landedOptions,
    bestDeal,
    sortedListings,
    visibleListings,
    isSettingsLoaded,
    bestInStockListing,
    isOutOfStock,
    detailData,
    alertState,
    reminders,
    handleShare,
    handleExportCsv,
    handleToggleAcquired,
    handleAddToWatchlist,
    priceVsAvg,
    availability,
    dealScore,
    reminderTarget,
    handleSelectCountry,
    handleToggleTaxExempt,
    handleToggleImportEstimate,
  };
}
