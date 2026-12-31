import { useCallback, useEffect, useState } from "react";
import {
  getAlerts,
  getStockWatches,
  getWatchlist,
} from "@/lib/storage";
import { fetchPriceInsight } from "@/lib/server-insights";
import { fetchProductImage } from "@/lib/server-images";
import { shoppingPhoto } from '@/lib/shopping-photos';
import { pickImageSourceUrls } from "@/lib/product-stock";
import {
  localAlternatives,
  pickAlternatives,
  type Alternative,
} from "@/lib/alternatives";
import { fetchAvailable } from "@/lib/server-catalog";
import { isServerConfigured } from "@/constants/oauth";
import type { PriceAlert, Product } from "@/lib/types";

type Options = {
  id: string;
  product: Product | null;
  isOutOfStock: boolean;
  effectiveCurrency: string;
};

export function useProductDetailData({
  id,
  product,
  isOutOfStock,
  effectiveCurrency,
}: Options) {
  const [insight, setInsight] = useState<string | null>(null);
  const [insightLoading, setInsightLoading] = useState(true);
  const [productImage, setProductImage] = useState<string | null>(null);
  // The hero is at most ~640 CSS px wide; keep the untouched source URL so an
  // unavailable thumbnail can still fall back to the original image.
  const [productImageFallback, setProductImageFallback] = useState<
    string | null
  >(null);
  const imageSourceUrls = pickImageSourceUrls(product?.listings);
  const imageSourceKey = imageSourceUrls.join("|");
  const storeImage = product && product.id === id ? product.imageUrl : undefined;
  const [stockWatches, setStockWatches] = useState<Record<string, boolean>>({});
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [alternatives, setAlternatives] = useState<Alternative[]>([]);

  const loadData = useCallback(
    async (signal?: { cancelled: boolean }) => {
      if (!id) return;
      setInsight(null);
      setInsightLoading(true);
      const photo = shoppingPhoto(id, storeImage);
      setProductImage(photo ?? null);
      setProductImageFallback(null);
      // Local data first: the screen must paint without waiting on the
      // optional server enrichment (LLM insight, generated image).
      const [stockWatchesData, alertsData] = await Promise.all([
        getStockWatches().catch(() => []),
        getAlerts().catch(() => []),
      ]);
      if (signal?.cancelled) return;
      setAlerts(alertsData);
      const watchMap: Record<string, boolean> = {};
      for (const watch of stockWatchesData) {
        if (watch.productId === id) watchMap[watch.distributorId] = true;
      }
      setStockWatches(watchMap);
      const retail = id.startsWith("retail-");
      if (retail) {
        setInsightLoading(false);
      } else {
        // Optional enrichment runs independently; a slow or failed server call
        // must not hold the product detail skeleton.
        void fetchPriceInsight(id)
          .then((data) => {
            if (signal?.cancelled) return;
            if (data) setInsight(data.insight);
            setInsightLoading(false);
          })
          .catch(() => {
            if (!signal?.cancelled) setInsightLoading(false);
          });
      }
      if (photo) return;
      if (retail && !imageSourceKey) return;
      void fetchProductImage(id, {
        sourceUrls: imageSourceKey ? imageSourceKey.split("|") : undefined,
        thumbWidth: 512,
      })
        .then((data) => {
          if (signal?.cancelled || !data) return;
          setProductImage(data.thumbnailUrl ?? data.imageUrl);
          setProductImageFallback(data.imageUrl);
        })
        .catch(() => {});
    },
    [id, imageSourceKey, storeImage],
  );

  useEffect(() => {
    const signal = { cancelled: false };
    // Defer the load so the effect does not synchronously cascade state updates.
    queueMicrotask(() => {
      void loadData(signal);
    });
    return () => {
      signal.cancelled = true;
    };
  }, [loadData]);

  useEffect(() => {
    if (!product?.category || !isOutOfStock) return;
    let active = true;
    (async () => {
      try {
        const next = isServerConfigured()
          ? pickAlternatives({
              product: { id, category: product.category },
              available: await fetchAvailable({
                category: product.category,
                currency: effectiveCurrency,
              }),
            })
          : localAlternatives(
              { id, category: product.category },
              await getWatchlist(),
              effectiveCurrency,
            );
        if (active) setAlternatives(next);
      } catch {
        if (active) setAlternatives([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [product?.category, isOutOfStock, effectiveCurrency, id]);

  return {
    insight,
    insightLoading,
    productImage,
    productImageFallback,
    stockWatches,
    setStockWatches,
    alerts,
    setAlerts,
    alternatives,
    loadData,
  };
}
