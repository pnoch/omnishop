import { useRef, useState } from "react";
import { canAddToWatchlist, shouldEnforceFreeLimits } from "@/lib/pro-features";
import { buildStoreProduct, storeProductId } from "@/lib/store-product";
import type { Product } from "@/lib/types";
import { storePriceRange, type WebLink } from "@/shared/web-discovery";

export type StoreAction = ReturnType<typeof useStoreAction>;

export function useStoreAction({
  storage,
  trackedIds,
  isPro,
  onPaywall,
  onSaved,
  onOpen,
}: {
  storage: {
    getWatchlist(): Promise<Product[]>;
    addToWatchlist(product: Product): Promise<boolean>;
  };
  trackedIds: Set<string>;
  isPro: boolean;
  onPaywall?: () => void;
  onSaved: (id: string, added: boolean) => void;
  onOpen: (id: string) => void;
}) {
  const saving = useRef(false);
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState<{ id: string; message: string }>();

  async function save(item: WebLink, id: string) {
    if (saving.current) return;
    saving.current = true;
    setPending(id);
    setError(undefined);
    try {
      const list = await storage.getWatchlist();
      if (list.some((p) => p.id === id)) {
        onSaved(id, false);
        return;
      }
      if (shouldEnforceFreeLimits() && !canAddToWatchlist(list.length, isPro)) {
        if (onPaywall) onPaywall();
        else setError({ id, message: "Free watchlist limit reached." });
        return;
      }
      const product = buildStoreProduct(item);
      if (!product) {
        setError({ id, message: "This listing can’t be saved." });
        return;
      }
      onSaved(id, await storage.addToWatchlist(product));
    } catch {
      setError({ id, message: "Couldn’t save to watchlist. Try again." });
    } finally {
      saving.current = false;
      setPending(undefined);
    }
  }

  return (item: WebLink) => {
    const id = storeProductId(item);
    const range = storePriceRange(item.store);
    if (!id || !range) return null;
    const saved = trackedIds.has(id);
    const text = saved
      ? "Open saved"
      : pending === id
        ? "Saving…"
        : range.max > range.min
          ? "Track starting price"
          : "Track price";
    return {
      text,
      label: `${text} ${item.title}`,
      disabled: !saved && !!pending,
      error: !saved && error?.id === id ? error.message : undefined,
      onPress: () => (saved ? onOpen(id) : void save(item, id)),
    };
  };
}
