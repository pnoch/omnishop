import { isPlausiblePrice, PRICE_SNAPSHOT_TTL_MS } from "../shared/const";
import { hasExchangeRate } from "../shared/src/currency";
import {
  storeIdentity,
  storeVariantKey,
} from "../shared/store-search";
import {
  storePriceRange,
  type StoreVariant,
  type WebLink,
} from "../shared/web-discovery";
import type { PriceSnapshot, Product } from "./types";

function storeUrl(item: WebLink, variantId?: string) {
  const base = `https://${item.host}/products/`;
  if (!item.url.startsWith(base)) return null;
  const match = /^([a-z0-9][a-z0-9-]{0,199})(?:\?variant=([1-9]\d{0,15}))?$/.exec(
    item.url.slice(base.length),
  );
  if (!match) return null;
  if (variantId) {
    if (match[2] !== variantId) return null;
  } else if (match[2]) return null;
  return base + match[1];
}

export function storeProductId(item: WebLink) {
  const key = item.store?.trackingKey;
  const identity = key ? storeIdentity(key) : undefined;
  if (!identity || identity.source.host !== item.host) return null;
  if (!storeUrl(item, identity.variantId)) return null;
  return key ?? null;
}

export function storeParentItem(product: Product): WebLink | null {
  const identity = storeIdentity(product.id);
  if (!identity || !product.id.startsWith("retail-")) return null;
  const variantSuffix = product.retailVariant?.title
    ? ` – ${product.retailVariant.title}`
    : "";
  const parentName =
    variantSuffix && product.name.endsWith(variantSuffix)
      ? product.name.slice(0, -variantSuffix.length).trim()
      : product.name;
  for (const listing of product.listings ?? []) {
    try {
      const url = new URL(listing.url);
      if (
        url.protocol !== "https:" ||
        url.hostname !== identity.source.host ||
        url.port ||
        url.username ||
        url.password ||
        url.hash ||
        !/^\/products\/[a-z0-9][a-z0-9-]{0,199}\/?$/i.test(url.pathname)
      )
        continue;
      const path = url.pathname.replace(/\/$/, "");
      return {
        title: parentName || product.name,
        host: identity.source.host,
        url: `https://${identity.source.host}${path}`,
        store: {
          trackingKey: `${identity.source.prefix}${identity.productId}`,
          available: true,
          ...(product.imageUrl ? { image: product.imageUrl } : {}),
          fetchedAt: Date.now(),
        },
      };
    } catch {
      continue;
    }
  }
  return null;
}

export function storeVariantLink(
  item: WebLink,
  variant: StoreVariant,
  fetchedAt = Date.now(),
): WebLink | null {
  const key = item.store?.trackingKey;
  const identity = key ? storeIdentity(key) : undefined;
  if (!key || !identity || identity.variantId) return null;
  if (!isPlausiblePrice(variant.price) || !variant.title.trim()) return null;
  const base = storeUrl(item);
  const variantKey = storeVariantKey(key, variant.id);
  const currency =
    variant.currency ?? storePriceRange(item.store)?.currency ?? "USD";
  if (!base || !variantKey || !hasExchangeRate(currency)) return null;
  const link: WebLink = {
    ...item,
    url: `${base}?variant=${variant.id}`,
    store: {
      ...item.store!,
      trackingKey: variantKey,
      available: variant.available,
      price: { min: variant.price, max: variant.price, currency },
      ...(currency === "USD"
        ? { usd: { min: variant.price, max: variant.price } }
        : { usd: undefined }),
      fetchedAt,
      variant: {
        id: variant.id,
        title: variant.title,
        ...(variant.sku ? { sku: variant.sku } : {}),
      },
    },
  };
  return storeProductId(link) ? link : null;
}

export function storeSnapshot(item: WebLink): PriceSnapshot | null {
  const available = item.store?.available;
  const range = storePriceRange(item.store);
  const id = storeProductId(item);
  const variant = id ? !!storeIdentity(id)?.variantId : false;
  if (
    !id ||
    !range ||
    (variant && range.min !== range.max) ||
    !isPlausiblePrice(range.min) ||
    !isPlausiblePrice(range.max) ||
    range.min > range.max ||
    !hasExchangeRate(range.currency) ||
    typeof available !== "boolean" ||
    !item.store?.fetchedAt ||
    !Number.isSafeInteger(item.store.fetchedAt) ||
    Date.now() - item.store.fetchedAt >= PRICE_SNAPSHOT_TTL_MS ||
    item.store.fetchedAt > Date.now() + 60000
  )
    return null;
  return {
    price: range.min,
    currency: range.currency,
    url: item.url,
    fetchedAt: item.store.fetchedAt,
    stockStatus: variant
      ? available
        ? "in_stock"
        : "out_of_stock"
      : !available
        ? "out_of_stock"
        : range.min === range.max
          ? "in_stock"
          : "unknown",
  };
}

export function buildStoreProduct(item: WebLink): Product | null {
  const id = storeProductId(item);
  const identity = id ? storeIdentity(id) : undefined;
  const source = identity?.source;
  const snapshot = storeSnapshot(item);
  const variant = identity?.variantId ? item.store?.variant : undefined;
  if (
    !id ||
    !source ||
    !snapshot ||
    (identity?.variantId && !variant) ||
    (variant && variant.id !== identity?.variantId)
  )
    return null;
  const { fetchedAt, ...quote } = snapshot;
  const date = new Date(fetchedAt).toISOString();
  const variantName =
    variant?.title && variant.title.toLowerCase() !== "default title"
      ? variant.title
      : undefined;
  return {
    id,
    modelNumber: id,
    name: variantName ? `${item.title} – ${variantName}` : item.title,
    brand: item.host,
    category: source.category,
    description: variant
      ? `${item.host} exact variant price and availability. Check delivery and taxes at the seller.`
      : `${item.host} starting price across variants. Check the seller for your preferred option and delivery.`,
    ...(variant
      ? {
          retailVariant: {
            id: variant.id,
            title: variant.title,
            ...(variant.sku ? { sku: variant.sku } : {}),
          },
        }
      : {}),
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
