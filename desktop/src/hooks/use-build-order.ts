import { useEffect, useMemo, useState } from "react";
import { storage } from "../storage";
import { activeProducts } from "../../../lib/acquired";
import {
  computeBuildOrder,
  type BuildOrderComparison,
} from "../../../lib/build-order";
import {
  landedCostOptions,
  resolveDestination,
} from "../../../lib/destination";
import type { Destination, LandedCostOptions } from "../../../lib/landed-cost";
import type { Product } from "../../../lib/types";

/**
 * Desktop counterpart of the mobile "Plan order" screen. The comparison itself
 * lives in lib/build-order, so this only maps local settings to a destination
 * and keeps the watchlist in state.
 */
export function useBuildOrder() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [options, setOptions] = useState<LandedCostOptions>({});
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [watchlist, settings] = await Promise.all([
          storage.getWatchlist(),
          storage.getSettings(),
        ]);
        if (!active) return;
        setProducts(watchlist);
        setDestination(
          resolveDestination(
            settings?.shipToCountry,
            settings?.displayCurrency,
            settings,
          ),
        );
        setOptions(
          landedCostOptions(
            settings?.taxExempt,
            settings?.includeImportEstimate,
          ),
        );
      } catch (e) {
        if (active) {
          setLoadError(
            e instanceof Error ? e.message : "Couldn't load your watchlist",
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const active = useMemo(
    () => (products ? activeProducts(products) : []),
    [products],
  );

  const comparison: BuildOrderComparison | null = useMemo(
    () =>
      products && destination
        ? computeBuildOrder(active, destination, options)
        : null,
    [products, active, destination, options],
  );

  return {
    products,
    active,
    destination,
    comparison,
    loadError,
    loaded: products !== null,
  };
}
