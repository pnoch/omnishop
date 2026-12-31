import { useCallback, useEffect, useRef, useState } from "react";
import { log } from "@shared/log";
import { storage } from "../storage";
import { getApiBaseUrl } from "../lib/api-base";
import { PRODUCT_CATALOG } from "@shared/catalog";
import type { AppSettings, DistributorListing, PriceAlert, Product } from "../../../lib/types";
import { composeLiveListings } from "../../../lib/live-prices";
import { useOfferPreview } from "../../../hooks/use-offer-preview";
import { fetchListingsWithTimeout } from "../lib/server-prices";
import { withTimeout } from "../../../lib/with-timeout";
import { rediscoverProduct } from "../../../lib/manual-add";
import { discoverListings } from "../../../lib/listing-discovery";
import { isAcquired } from "../../../lib/acquired";
import { isTauri } from "../lib/tauri";

async function loadCachedOffers(productId: string) {
  const { createTRPCClient } = await import("../lib/trpc");
  return (await withTimeout(createTRPCClient().products.cachedOffers.query({ productId }), 4000)) ?? [];
}

export function useProductDetailData({
  id,
  showToast,
}: {
  id?: string;
  showToast: (message: string) => void;
}) {
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [isTracked, setIsTracked] = useState(true);
  const preview = useOfferPreview(
    !loading && !isTracked && product?.id === id ? id : undefined,
    getApiBaseUrl() ? loadCachedOffers : undefined,
  );
  const [displayCurrency, setDisplayCurrency] = useState("USD");
  const [shippingRegion, setShippingRegion] = useState("Asia-Pacific");
  const [deliverySettings, setDeliverySettings] = useState<AppSettings>();
  const [regionFilter, setRegionFilter] = useState<string>("all");
  const [insight, setInsight] = useState<string | null>(null);
  const [insightLoading, setInsightLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [livePriceLoading, setLivePriceLoading] = useState(false);
  const [stockWatches, setStockWatches] = useState<Record<string, boolean>>({});
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<number | null>(null);
  const [findingPrices, setFindingPrices] = useState(false);
  const loadIdRef = useRef(0);

  const loadProduct = useCallback(async () => {
    if (!id) return;
    const myId = ++loadIdRef.current;
    setLoading(true);
    setLivePriceLoading(true);
    setLoadError(null);
    setRegionFilter("all");
    try {
      const [products, settings, watches, allAlerts] = await Promise.all([
        storage.getWatchlist(),
        storage.getSettings(),
        storage.getStockWatches(),
        storage.getAlerts(),
      ]);
      if (loadIdRef.current !== myId) return;
      const found = products.find((p) => p.id === id);
      const catalogEntry = found ? null : PRODUCT_CATALOG.find((p) => p.id === id);
      if (loadIdRef.current === myId) {
        setProduct(
          found ??
            (catalogEntry
              ? { ...catalogEntry, addedAt: "", isWatched: false, listings: [] }
              : null),
        );
        setIsTracked(!!found);
      }
      if (loadIdRef.current !== myId) return;
      if (loadIdRef.current === myId) {
        setDisplayCurrency(settings.displayCurrency ?? "USD");
        setShippingRegion(settings.shippingRegion ?? "Asia-Pacific");
        setDeliverySettings(settings);
      }
      if (loadIdRef.current === myId) {
        const map: Record<string, boolean> = {};
        for (const w of watches) if (w.productId === id) map[w.distributorId] = true;
        setStockWatches(map);
      }
      if (loadIdRef.current === myId) {
        setAlerts(allAlerts.filter((a) => a.productId === id));
      }
      if (loadIdRef.current === myId && found && (found.listings ?? []).length > 0 && getApiBaseUrl()) {
        try {
          const { createTRPCClient } = await import("../lib/trpc");
          const client = createTRPCClient();
          const seeds = found.listings ?? [];
          const results = await fetchListingsWithTimeout(client, seeds, found.modelNumber);
          if (loadIdRef.current === myId && results.some((r) => r?.snapshot)) {
            const merged = composeLiveListings(seeds, results);
            await storage.updateProductListings(id, merged);
            if (loadIdRef.current !== myId) return;
            const refreshed = await storage.getWatchlist();
            if (loadIdRef.current !== myId) return;
            const updated = refreshed.find((p) => p.id === id);
            if (loadIdRef.current === myId && updated) {
              setProduct(updated);
              setLastRefreshedAt(Date.now());
            }
          }
        } catch {
          // live refresh is best-effort; cached listings stay visible
        }
      }
    } catch (e) {
      if (loadIdRef.current === myId) {
        setLoadError(e instanceof Error ? e.message : "Couldn't load product");
      }
    } finally {
      if (loadIdRef.current === myId) {
        setLoading(false);
        setLivePriceLoading(false);
      }
    }

    if (id?.startsWith("retail-")) {
      if (loadIdRef.current === myId) {
        setInsight(null);
        setInsightLoading(false);
      }
      return;
    }
    if (!isTauri()) {
      const base = getApiBaseUrl();
      if (base) {
        if (loadIdRef.current === myId) setInsightLoading(true);
        try {
          const { createTRPCClient } = await import("../lib/trpc");
          const client = createTRPCClient();
          const result = await withTimeout(
            client.insights.get.query({ productId: id ?? "" }),
            4000,
          );
          if (loadIdRef.current === myId) {
            if (result) setInsight(result.insight);
            setInsightLoading(false);
          }
        } catch (e) {
          log.error("[ProductDetail] insight fetch failed", e);
          if (loadIdRef.current === myId) setInsightLoading(false);
        }
      }
      return;
    }
    const base = getApiBaseUrl();
    if (base && loadIdRef.current === myId) {
      setInsightLoading(true);
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const { byoLlmHeaders } = await import("../lib/trpc");
        const res = (await withTimeout(
          invoke("fetch_price_insight", {
            apiBaseUrl: base,
            productId: id,
            llmHeaders: await byoLlmHeaders(),
          }),
          4000,
        )) as { insight?: unknown } | null;
        if (loadIdRef.current === myId) {
          if (res && typeof res.insight === "string" && res.insight) setInsight(res.insight);
          setInsightLoading(false);
        }
      } catch (e) {
        log.error("[ProductDetail] insight fetch failed", e);
        if (loadIdRef.current === myId) setInsightLoading(false);
      }
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    const generation = loadIdRef;
    queueMicrotask(() => {
      if (active) void loadProduct();
    });
    return () => {
      active = false;
      generation.current++;
    };
  }, [loadProduct]);

  const handleFindPrices = useCallback(async () => {
    if (!product?.modelNumber || product.id !== id || findingPrices) return;
    const generation = loadIdRef.current;
    if (isTracked) setFindingPrices(true);
    try {
      if (!isTracked) {
        const result = await preview.find(product);
        if (!result || generation !== loadIdRef.current) return;
        const { found, timedOut } = result;
        if (found > 0) {
          showToast(
            `Found prices at ${found} distributor${found === 1 ? "" : "s"}`,
          );
        } else if (timedOut) {
          showToast("Search timed out — try again");
        } else if (getApiBaseUrl()) {
          showToast(
            "Still checking distributors — tap Find prices again in a moment",
          );
        } else {
          showToast("No prices found");
        }
        return;
      }
      const { discovered, timedOut } = await rediscoverProduct({
        storage: {
          updateProductListings: (pid: string, listings: DistributorListing[]) =>
            storage.updateProductListings(pid, listings),
        },
        discover: discoverListings,
        productId: product.id,
        modelNumber: product.modelNumber,
      });
      if (generation !== loadIdRef.current) return;
      await loadProduct();
      if (discovered > 0) {
        showToast(`Found prices at ${discovered} distributor${discovered === 1 ? "" : "s"}`);
      } else if (timedOut) {
        showToast("Search timed out — try again");
      } else {
        showToast("No prices found");
      }
    } catch (e) {
      log.error("[Product] price discovery failed", e);
      showToast("Couldn't find prices");
    } finally {
      if (isTracked) setFindingPrices(false);
    }
  }, [product, id, findingPrices, isTracked, loadProduct, showToast, preview]);

  const handleAddToWatchlist = useCallback(async () => {
    if (!product || product.id !== id || isTracked) return;
    try {
      await preview.save(product, (value) => storage.addToWatchlist(value), async () => {
        showToast("Added to watchlist");
        await loadProduct();
      });
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed");
    }
  }, [product, id, isTracked, preview, loadProduct, showToast]);

  const handleToggleAcquired = useCallback(async () => {
    if (!product) return;
    try {
      await storage.updateProductAcquired(
        product.id,
        isAcquired(product) ? null : new Date().toISOString(),
      );
      const refreshed = await storage.getWatchlist();
      const found = refreshed.find((p) => p.id === product.id);
      if (found) setProduct(found);
    } catch {
      showToast("Couldn't update. Please try again.");
    }
  }, [product, showToast]);

  return {
    product: product && !isTracked ? { ...product, listings: preview.listings } : product,
    loading,
    isTracked,
    addingToWatchlist: !isTracked && preview.phase === "saving",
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
    findingPrices: isTracked ? findingPrices : preview.phase === "finding" || preview.phase === "loading",
    loadProduct,
    handleFindPrices,
    handleAddToWatchlist,
    handleToggleAcquired,
  };
}
