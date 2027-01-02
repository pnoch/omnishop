import { MAX_DISCOVERY_QUERY } from "./const";

import type { Distributor, PriceSnapshot } from "./src/types";

export function isSellerUrl(raw: string, seller: Distributor) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.port || url.username || url.password)
      return false;
    if (seller.id === "winncom-us" && url.hostname === "store.winncom.com")
      return true;
    return (
      url.hostname.replace(/^www\./, "") ===
      new URL(seller.website).hostname.replace(/^www\./, "")
    );
  } catch {
    return false;
  }
}
export type SearchOffer = PriceSnapshot & {
  stockStatus: "in_stock";
  distributorId: string;
  productId: string;
  modelNumber: string;
  category: string;
};
export type StorePriceRange = {
  min: number;
  max: number;
  currency: string;
};
export type StoreVariant = {
  id: string;
  title: string;
  sku?: string;
  price: number;
  currency?: string;
  available: boolean;
  weightKg?: number;
};
export type StoreOptions = {
  fetchedAt: number;
  variants: StoreVariant[];
  currency?: string;
};
export type WebLink = {
  store?: {
    trackingKey?: string;
    fetchedAt?: number;
    available: boolean;
    image?: string;
    price?: StorePriceRange;
    usd?: { min: number; max: number };
    variant?: { id: string; title: string; sku?: string };
  };
  title: string;
  url: string;
  host: string;
  listed?: Pick<PriceSnapshot, "price" | "currency">;
};

export function storePriceRange(
  store: WebLink["store"] | undefined,
): StorePriceRange | undefined {
  if (!store) return undefined;
  if (store.price) return store.price;
  if (store.usd) return { ...store.usd, currency: "USD" };
  return undefined;
}
export type WebDiscovery = { offers?: SearchOffer[] } & (
  | { kind: "results"; links: WebLink[] }
  | { kind: "disabled" | "limit" | "empty" | "unavailable" }
);

export function webQuery(input: string) {
  const q = input.trim().replace(/\s+/g, " ");
  if (
    q.length < 2 ||
    q.length > MAX_DISCOVERY_QUERY ||
    q.split(" ").length > 50
  )
    return null;
  if (/@|:\/\/|\bwww\.|\bvin\b|\b[A-HJ-NPR-Z0-9]{17}\b/i.test(q)) return null;
  return q;
}

export function webFallbacks(query: string) {
  const text = encodeURIComponent(query);
  return [
    {
      title: "Google Shopping",
      url: `https://www.google.com/search?tbm=shop&q=${text}`,
    },
    { title: "Brave Search", url: `https://search.brave.com/search?q=${text}` },
  ];
}

export const webStatus = {
  loading: "Searching the web…",
  disabled: "Continue in your browser with this search.",
  limit: "Search limit reached. Continue in your browser.",
  empty: "No web matches. Try fewer words or another search engine.",
  unavailable: "Web results are unavailable. Try a browser search.",
  results:
    "Results from Brave Search. Verify price, stock and fit with the seller.",
};
