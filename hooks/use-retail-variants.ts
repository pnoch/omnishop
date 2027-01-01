import { useMemo, useState } from "react";
import {
  buildStoreProduct,
  storeParentItem,
  storeVariantLink,
} from "../lib/store-product";
import type { Product } from "../lib/types";
import type { StoreOptions, StoreVariant } from "../shared/web-discovery";

export function useRetailVariants(
  product: Product | null,
  loadOptions?: (
    modelNumber: string,
    url?: string,
  ) => Promise<StoreOptions | null>,
) {
  const parentItem = useMemo(
    () => (product ? storeParentItem(product) : null),
    [product],
  );
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<StoreOptions | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [selectedId, setSelectedId] = useState<string>();

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (options || loading) return;
    if (!parentItem || !loadOptions) {
      setError("Variants are unavailable for this product.");
      return;
    }
    setLoading(true);
    setError(undefined);
    try {
      const result = await loadOptions(
        parentItem.store!.trackingKey!,
        parentItem.url,
      );
      if (!result || !result.variants.length) {
        setError("Variants are unavailable. Open the seller page.");
        return;
      }
      setOptions(result);
      if (result.variants.length === 1) setSelectedId(result.variants[0].id);
    } catch {
      setError("Could not load variants. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const variant: StoreVariant | undefined = options?.variants.find(
    (row) => row.id === selectedId,
  );
  const selectedLink =
    parentItem && variant && options
      ? storeVariantLink(parentItem, variant, options.fetchedAt)
      : null;
  const selectedProduct = selectedLink ? buildStoreProduct(selectedLink) : null;

  return {
    available: !!parentItem && !!loadOptions,
    open,
    loading,
    error,
    options,
    selectedId,
    variant,
    selectedProduct,
    select: setSelectedId,
    toggle,
  };
}
