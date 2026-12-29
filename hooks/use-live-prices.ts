import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { PRODUCT_CATALOG } from "@shared/catalog";
import { SAMPLE_LISTINGS } from "@/lib/sample-data";
import {
  composeLiveListings,
  deriveListingQueries,
  listingTargets,
} from "@/lib/live-prices";
import { getWatchlist, updateProductListings } from "@/lib/storage";
import type { DistributorListing, Product } from "@/lib/types";
import { isAutomaticProduct } from "@/lib/marketplace";

const PERSIST_DEBOUNCE_MS = 500;

// A catalog entry lacks the watchlist-only fields; synthesize a full Product so
// the detail screen can preview an untracked product before it is added.
function catalogProductFor(productId: string): Product | null {
  const entry = PRODUCT_CATALOG.find((p) => p.id === productId);
  if (!entry) return null;
  return { ...entry, addedAt: "", isWatched: false, listings: [] };
}

// Older versions saved full demo histories. Match the entire series to avoid
// discarding a real or manual quote just because its price matches a demo.
function withoutSampleOffers(product: Product): Product {
  const samples = SAMPLE_LISTINGS[product.id];
  if (!samples || !product.listings?.length) return product;
  const listings = product.listings.filter(listing => {
    const sample = samples.find(s => s.distributorId === listing.distributorId);
    if (!sample || listing.priceSource === "manual" || listing.url !== sample.url ||
        listing.price !== sample.price || listing.currency !== sample.currency ||
        listing.stockStatus !== sample.stockStatus || listing.priceHistory?.length !== sample.priceHistory.length) return true;
    return !sample.priceHistory.every((point, i) => {
      const stored = listing.priceHistory[i];
      return stored.price === point.price && stored.currency === point.currency && stored.stockStatus === point.stockStatus;
    });
  });
  return listings.length === product.listings.length ? product : { ...product, listings };
}

function targetsFor(product: Product) {
  return isAutomaticProduct(product) ? listingTargets(product.id, product.listings ?? []) : product.listings ?? [];
}

export function useLiveProduct(
  productId: string,
  options?: { allowCatalog?: boolean },
) {
  const queryClient = useQueryClient();
  const generationRef = useRef(0);
  const [product, setProduct] = useState<Product | null>(null);
  const [isTracked, setIsTracked] = useState(false);
  const seedListings = useMemo(() => product ? targetsFor(product) : [], [product]);
  const [loaded, setLoaded] = useState(false);
  const allowCatalog = options?.allowCatalog ?? false;

  const loadSeed = useCallback(async () => {
    const gen = ++generationRef.current;
    // A storage read failure must still mark the hook loaded, or the screen
    // hangs on its skeleton forever.
    const watchlist = await getWatchlist().catch(() => []);
    if (gen !== generationRef.current) return;
    const found = watchlist.find((p) => p.id === productId);
    // Reset before resolving so the persist effect cannot write the previous
    // product's listings under the new id.
    setLoaded(false);
    setProduct(found ? withoutSampleOffers(found) : allowCatalog ? catalogProductFor(productId) : null);
    setIsTracked(!!found);
    setLoaded(true);
  }, [productId, allowCatalog]);

  useEffect(() => {
    // Defer the load so the effect does not synchronously cascade state updates.
    queueMicrotask(() => {
      void loadSeed();
    });
    const generation = generationRef.current;
    return () => {
      if (generationRef.current === generation) generationRef.current += 1;
    };
  }, [loadSeed]);

  const modelNumber =
    product?.modelNumber ??
    PRODUCT_CATALOG.find((p) => p.id === productId)?.modelNumber ??
    null;

  const queries = useMemo(
    () => (modelNumber && (!product || isAutomaticProduct(product)) ? deriveListingQueries(modelNumber, seedListings) : []),
    [modelNumber, seedListings, product],
  );

  const results = useQueries({ queries });

  // `results` is a new array on every render; key the derived listings on
  // `dataUpdatedAt` so they only recompute when a query actually resolves.
  const persistKey = useMemo(
    () => results.map((r) => r.dataUpdatedAt).join("|"),
    [results],
  );
  // Intentional cache key: `results` changes every render, `persistKey` only
  // when a query resolves new data.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableResults = useMemo(() => results, [persistKey]);

  const listings = useMemo(
    () =>
      composeLiveListings(
        seedListings,
        stableResults.map((r) => r.data ?? null),
      ),
    [seedListings, stableResults],
  );

  const listingsRef = useRef<DistributorListing[]>([]);
  useEffect(() => {
    listingsRef.current = listings;
  }, [listings]);

  const hasLiveData = useMemo(
    () => results.some((r) => r.data != null),
    [results],
  );

  useEffect(() => {
    if (!loaded || !isTracked || product?.id !== productId || !hasLiveData || !listings.length) return;
    const timer = setTimeout(() => {
      void updateProductListings(productId, listingsRef.current).catch(() => {});
    }, PERSIST_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [loaded, isTracked, product, productId, persistKey, hasLiveData, listings.length]);

  const refresh = useCallback(async () => {
    // A storage read failure must not reject unhandled from the "Try Again" CTA.
    const watchlist = await getWatchlist().catch(() => []);
    const found = watchlist.find((p) => p.id === productId);
    const next = found ? withoutSampleOffers(found) : allowCatalog ? catalogProductFor(productId) : null;
    await loadSeed();
    const keys = next && isAutomaticProduct(next)
      ? deriveListingQueries(next.modelNumber, targetsFor(next)).map((q) => q.queryKey)
      : [];
    await Promise.all(
      keys.map((key) => queryClient.refetchQueries({ queryKey: key })),
    );
    return keys.some((key) => queryClient.getQueryData(key) != null);
  }, [allowCatalog, loadSeed, productId, queryClient]);

  const isRefreshingAny = results.some((r) => r.isFetching);

  const lastUpdatedAt = useMemo(() => {
    let max = 0;
    for (const listing of listings) {
      const checkedAt = Date.parse(listing.lastChecked);
      if (checkedAt > max) max = checkedAt;
    }
    return max || null;
  }, [listings]);

  return {
    product,
    isTracked,
    listings,
    loaded,
    isRefreshingAny,
    lastUpdatedAt,
    refresh,
    reloadSeed: loadSeed,
  };
}

export function useLiveWatchlist() {
  const queryClient = useQueryClient();
  const generationRef = useRef(0);
  const [products, setProducts] = useState<Product[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const gen = ++generationRef.current;
    // A storage read failure must still mark the hook loaded, or the screen
    // hangs on its skeleton forever.
    const list = await getWatchlist().catch(() => []);
    if (gen !== generationRef.current) return;
    setProducts(list.map(withoutSampleOffers));
    setLoaded(true);
  }, []);

  useEffect(() => {
    void reload();
    const generation = generationRef.current;
    return () => {
      if (generationRef.current === generation) generationRef.current += 1;
    };
  }, [reload]);

  const queries = useMemo(
    () =>
      products.flatMap((p) =>
        isAutomaticProduct(p) ? deriveListingQueries(p.modelNumber, targetsFor(p)) : [],
      ),
    [products],
  );

  const results = useQueries({ queries });

  // `results` is a new array on every render (useQueries), so key the derived
  // values on dataUpdatedAt (which changes only when a query resolves new data)
  // instead — otherwise `liveProducts` is new every render and invalidates every
  // downstream memo and list row on the Watchlist.
  const persistKey = useMemo(
    () => results.map((r) => r.dataUpdatedAt).join("|"),
    [results],
  );
  // Intentional cache key: `results` changes every render, `persistKey` only
  // when a query resolves new data.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableResults = useMemo(() => results, [persistKey]);

  const liveProducts = useMemo(() => {
    const next: Product[] = [];
    let idx = 0;
    for (const p of products) {
      if (!isAutomaticProduct(p)) {
        next.push(p);
        continue;
      }
      const targets = targetsFor(p);
      const count = targets.length;
      const productResults = stableResults
        .slice(idx, idx + count)
        .map((r) => r.data ?? null);
      idx += count;
      next.push({
        ...p,
        listings: composeLiveListings(targets, productResults),
      });
    }
    return next;
  }, [products, stableResults]);

  const hasLiveData = useMemo(
    () => results.some((r) => r.data != null),
    [results],
  );

  useEffect(() => {
    if (!loaded || !hasLiveData) return;
    const timer = setTimeout(() => {
      let idx = 0;
      for (const p of liveProducts) {
        if (!isAutomaticProduct(p)) continue;
        const count = targetsFor(p).length;
        const hasLive = stableResults
          .slice(idx, idx + count)
          .some((r) => r.data != null);
        idx += count;
        if (hasLive && p.listings.length) void updateProductListings(p.id, p.listings).catch(() => {});
      }
    }, PERSIST_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [loaded, liveProducts, stableResults, hasLiveData]);

  const refreshAll = useCallback(async () => {
    // Read the watchlist fresh and derive the keys from it rather than the
    // memoized `queries` closure: a product added since the last render would
    // otherwise be missed by this call (mirrors useLiveProduct.refresh). An
    // empty watchlist has nothing to refresh, so report success — the header's
    // "Refresh all" button shows a "server unreachable" alert on false.
    const list = await getWatchlist().catch(() => []);
    await reload();
    const keys = list.flatMap((p) =>
      isAutomaticProduct(p) ? deriveListingQueries(p.modelNumber, targetsFor(p)).map((q) => q.queryKey) : [],
    );
    if (keys.length === 0) return true;
    await Promise.all(
      keys.map((key) => queryClient.refetchQueries({ queryKey: key })),
    );
    return keys.some((key) => queryClient.getQueryData(key) != null);
  }, [reload, queryClient]);

  const isRefreshingAny = results.some((r) => r.isFetching);

  const lastUpdatedAt = useMemo(() => {
    let max = 0;
    for (const r of results) {
      if (r.data != null && r.dataUpdatedAt > max) max = r.dataUpdatedAt;
    }
    return max || null;
  }, [results]);

  return {
    products: liveProducts,
    loaded,
    isRefreshingAny,
    lastUpdatedAt,
    reload,
    refreshAll,
  };
}
