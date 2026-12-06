import { useCallback, useEffect, useMemo, useState } from "react";
import { storage } from "../storage";
import { activeProducts } from "../../../lib/acquired";
import { computeSourcing, type SourcingSummary } from "../../../lib/reseller";
import type { Destination, LandedCostOptions } from "../../../lib/landed-cost";
import type { AppSettings, Product } from "../../../lib/types";

export interface SourcingInput {
  quantity: number | null;
  targetSellPrice: number | null;
}

/**
 * Desktop counterpart of the mobile sourcing sheet. The margins come from the
 * shared computeSourcing; this hook only loads the watchlist, maps the shipping
 * settings to a destination, and persists edits through the same storage API.
 */
export function useSourcing() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [options, setOptions] = useState<LandedCostOptions>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const apply = useCallback(
    (watchlist: Product[], settings: AppSettings | null) => {
      setProducts(watchlist);
      setDestination(
        settings?.shipToCountry
          ? {
              countryCode: settings.shipToCountry,
              currency: settings.displayCurrency ?? "USD",
            }
          : null,
      );
      setOptions({
        taxExempt: settings?.taxExempt,
        includeImportEstimate: settings?.includeImportEstimate,
      });
    },
    [],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [watchlist, settings] = await Promise.all([
          storage.getWatchlist(),
          storage.getSettings(),
        ]);
        if (!active) return;
        apply(watchlist, settings);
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
  }, [apply]);

  const refresh = useCallback(async () => {
    const [watchlist, settings] = await Promise.all([
      storage.getWatchlist(),
      storage.getSettings(),
    ]);
    apply(watchlist, settings);
  }, [apply]);

  const active = useMemo(
    () => (products ? activeProducts(products) : []),
    [products],
  );

  const summary: SourcingSummary | null = useMemo(
    () => (products && destination ? computeSourcing(active, destination, options) : null),
    [products, active, destination, options],
  );

  const saveSourcing = useCallback(
    async (productId: string, input: SourcingInput) => {
      setSavingId(productId);
      try {
        await storage.updateProductSourcing(productId, {
          quantity: input.quantity,
          targetSellPrice: input.targetSellPrice,
          sellCurrency: destination?.currency ?? "USD",
        });
        await refresh();
      } finally {
        setSavingId(null);
      }
    },
    [destination?.currency, refresh],
  );

  return {
    products,
    active,
    destination,
    summary,
    loadError,
    loaded: products !== null,
    savingId,
    saveSourcing,
  };
}
