import { isPlausiblePrice, PRICE_SNAPSHOT_TTL_MS } from "../shared/const";
import { storeSource } from "../shared/store-search";
import type { WebLink } from "../shared/web-discovery";
import type { PriceSnapshot, Product } from "./types";

export function storeProductId(item: WebLink) {
  const key = item.store?.trackingKey;
  const source = key && storeSource(key);
  const base = `https://${item.host}/products/`;
  if (
    !source ||
    source.host !== item.host ||
    !item.url.startsWith(base) ||
    !/^[a-z0-9][a-z0-9-]{0,199}$/i.test(item.url.slice(base.length))
  )
    return null;
  return key ?? null;
}

export function storeSnapshot(item: WebLink): PriceSnapshot | null {
  const { usd, available, fetchedAt } = item.store ?? {};
  if (
    !storeProductId(item) ||
    !usd ||
    !isPlausiblePrice(usd.min) ||
    !isPlausiblePrice(usd.max) ||
    usd.min > usd.max ||
    typeof available !== "boolean" ||
    !fetchedAt ||
    !Number.isSafeInteger(fetchedAt) ||
    Date.now() - fetchedAt >= PRICE_SNAPSHOT_TTL_MS ||
    fetchedAt > Date.now() + 60000
  )
    return null;
  return {
    price: usd.min,
    currency: "USD",
    url: item.url,
    fetchedAt,
    stockStatus: !available
      ? "out_of_stock"
      : usd.min === usd.max
        ? "in_stock"
        : "unknown",
  };
}

export function buildStoreProduct(item: WebLink): Product | null {
  const id = storeProductId(item);
  const source = id && storeSource(id);
  const snapshot = storeSnapshot(item);
  if (!id || !source || !snapshot) return null;
  const { fetchedAt, ...quote } = snapshot;
  const date = new Date(fetchedAt).toISOString();
  return {
    id,
    modelNumber: id,
    name: item.title,
    brand: item.host,
    category: source.category,
    description: `${item.host} starting price across variants. Check the seller for your preferred option and delivery.`,
    imageUrl: item.store?.image,
    addedAt: new Date().toISOString(),
    lastRefreshed: date,
    isWatched: true,
    listings: [
      {
        ...quote,
        distributorId: source.distributorId,
        productId: id,
        lastChecked: date,
        priceHistory: [
          {
            date,
            price: quote.price,
            currency: quote.currency,
            stockStatus: quote.stockStatus,
          },
        ],
      },
    ],
  };
}
