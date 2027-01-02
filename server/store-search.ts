import { z } from "zod";
import { isPlausiblePrice } from "../shared/const";
import { CURRENCIES } from "../shared/src/currency";
import {
  isStoreAccessoryTitle,
  matchesStoreCategory,
  matchingStoreLinks,
  storeCategoryQuery,
  storeHosts,
  storeIdentity,
  storeModels,
  storeSources,
  type StoreCategory,
  type StoreModelId,
} from "../shared/store-search";
import type {
  StoreOptions,
  StoreVariant,
  WebLink,
} from "../shared/web-discovery";
import type { PriceSnapshot } from "../lib/types";
import { storeSnapshot } from "../lib/store-product";
import { readCapped } from "./product-parse";

const FEED_MAX_CHARS = 1_000_000;
const MAX_STORE_FEED_PRICE = 1_000_000;
const feed = z.object({
  resources: z.object({
    results: z.object({ products: z.array(z.unknown()).max(10) }),
  }),
});
const product = z.object({
  id: z.number().int().positive().safe().optional(),
  title: z.string().trim().min(1).max(240),
  handle: z
    .string()
    .max(200)
    .regex(/^[a-z0-9][a-z0-9-]*$/i),
  image: z.unknown().optional(),
  available: z.boolean(),
  price_min: z.unknown(),
  price_max: z.unknown(),
});
const price = z
  .string()
  .regex(/^\d+(?:\.\d{1,2})?$/)
  .transform(Number)
  .refine(isPlausiblePrice);

function thumbnail(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^https:\/\/cdn\.shopify\.com\/s\/files\/[\w/.-]+\.(?:jpg|jpeg|webp|png)(?:\?[^#]*)?$/i.test(
      value,
    )
  )
    return;
  const url = new URL(value);
  url.search = "?width=180";
  return url.href;
}

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
function storeCurrency(response: Response) {
  const cookies = response.headers
    .getSetCookie()
    .filter((c) => /^cart_currency=/i.test(c));
  if (cookies.length !== 1) return;
  const currency = /^cart_currency=([A-Z]{3})(?:;|$)/i
    .exec(cookies[0]!)
    ?.[1]?.toUpperCase();
  return currency && CURRENCIES.includes(currency) ? currency : undefined;
}

async function lookup(
  host: string,
  category: StoreCategory,
  fetcher: Fetcher,
  query: string = category,
): Promise<WebLink[]> {
  const params = new URLSearchParams({
    q: query,
    "resources[type]": "product",
    "resources[limit]": "8",
  });
  const response = await fetcher(
    `https://${host}/search/suggest.json?${params}`,
    {
      redirect: "error",
      signal: AbortSignal.timeout(6500),
      headers: { Accept: "application/json" },
    },
  );
  if (!response.ok) {
    await response.body?.cancel();
    return [];
  }
  const body = await readCapped(response, FEED_MAX_CHARS);
  if (!body) return [];
  const data = feed.parse(JSON.parse(body));
  const currency = storeCurrency(response);
  const links = new Map<string, WebLink>();
  const source = storeSources.find(
    (s) => s.host === host && s.category === category,
  );
  const fetchedAt = Date.now();
  for (const item of data.resources.results.products) {
    const parsed = product.safeParse(item);
    if (!parsed.success) continue;
    const { title, handle, image, available, price_min, price_max } =
      parsed.data;
    if (!matchesStoreCategory(title, category) || isStoreAccessoryTitle(title))
      continue;
    const min = price.safeParse(price_min),
      max = price.safeParse(price_max);
    if ((max.success && max.data > MAX_STORE_FEED_PRICE) || (min.success && min.data > MAX_STORE_FEED_PRICE))
      continue;
    const range =
      currency && min.success && max.success && min.data <= max.data
        ? { min: min.data, max: max.data, currency }
        : undefined;
    links.set(handle, {
      title,
      host,
      url: `https://${host}/products/${handle}`,
      store: {
        available,
        image: thumbnail(image),
        ...(range
          ? {
              price: range,
              ...(currency === "USD"
                ? { usd: { min: range.min, max: range.max } }
                : {}),
            }
          : {}),
        fetchedAt,
        trackingKey:
          source && parsed.data.id && range
            ? source.prefix + parsed.data.id
            : undefined,
      },
    });
  }
  return [...links.values()];
}

export type StoreSearch = ((
  category: StoreCategory,
) => Promise<WebLink[]>) & {
  model: (modelId: StoreModelId) => Promise<WebLink[]>;
  source: (host: string, category: StoreCategory) => Promise<WebLink[]>;
};

export function createStoreSearch(fetcher: Fetcher): StoreSearch {
  // Fixed categories and models bound both cache size and concurrent requests.
  const cache = new Map<string, { until: number; job: Promise<WebLink[]> }>();
  function run(
    key: string,
    entries: readonly {
      host: string;
      category: StoreCategory;
      query?: string;
    }[],
  ) {
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return hit.job;
    const job = Promise.all(
      entries.map(({ host, category, query }) =>
        lookup(
          host,
          category,
          fetcher,
          query ?? storeCategoryQuery(category, host),
        ).catch(() => []),
      ),
    ).then((lists) =>
      lists
        .flatMap((list) => list.map((row, rank) => ({ row, rank })))
        .sort((a, b) => a.rank - b.rank)
        .map((entry) => entry.row),
    );
    cache.set(key, { until: Date.now() + 120_000, job });
    return job;
  }
  const search = ((category: StoreCategory) =>
    run(
      `category:${category}`,
      storeHosts[category].map((host) => ({ host, category })),
    )) as StoreSearch;
  search.model = async (modelId) => {
    if (!Object.hasOwn(storeModels, modelId)) return [];
    const model = storeModels[modelId];
    if (!storeHosts[model.category].includes(model.host)) return [];
    const rows = await run(`model:${modelId}`, [
      { host: model.host, category: model.category, query: model.query },
    ]);
    return matchingStoreLinks(
      rows,
      model.terms[0]!,
      false,
      false,
      [],
      [modelId],
    );
  };
  search.source = (host, category) => {
    if (!storeHosts[category].includes(host)) return Promise.resolve([]);
    return run(`source:${host}:${category}`, [{ host, category }]);
  };
  return search;
}
const detail = z.object({
  id: z.number().int().positive().safe(),
  title: z.string().trim().min(1).max(240),
  handle: z
    .string()
    .max(200)
    .regex(/^[a-z0-9][a-z0-9-]*$/i),
  available: z.boolean(),
  price_min: z.number().int().positive().max(1_000_000_000),
  price_max: z.number().int().positive().max(1_000_000_000),
  variants: z.array(z.unknown()).max(250).optional(),
});
const variant = z.object({
  id: z.number().int().positive().safe(),
  title: z.string().trim().min(1).max(240),
  sku: z.string().max(120).nullable().optional(),
  available: z.boolean(),
  price: z.number().int().positive().max(1_000_000_000),
  weight: z.number().nonnegative().max(10_000_000).optional(),
});

function usableVariants(rows: unknown, currency: string): StoreVariant[] {
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  const variants: StoreVariant[] = [];
  for (const row of rows) {
    const parsed = variant.safeParse(row);
    if (!parsed.success) continue;
    const id = String(parsed.data.id);
    if (seen.has(id)) continue;
    const price = parsed.data.price / 100;
    if (!isPlausiblePrice(price)) continue;
    seen.add(id);
    const sku = parsed.data.sku?.trim();
    const weight = Math.round(parsed.data.weight ?? 0);
    variants.push({
      id,
      title: parsed.data.title,
      ...(sku ? { sku } : {}),
      price,
      currency,
      available: parsed.data.available,
      ...(weight > 0 ? { weightKg: weight / 1000 } : {}),
    });
    if (variants.length >= 100) break;
  }
  return variants;
}

function storeHandle(
  host: string,
  hint: string | undefined,
  variantId?: string,
) {
  if (!hint) return;
  try {
    const url = new URL(hint);
    if (
      url.protocol !== "https:" ||
      url.hostname !== host ||
      url.port ||
      url.username ||
      url.password ||
      url.hash ||
      !url.pathname.startsWith("/products/")
    )
      return;
    if (variantId) {
      if (url.search !== `?variant=${variantId}`) return;
    } else if (url.search) return;
    const handle = url.pathname.slice("/products/".length);
    if (!/^[a-z0-9][a-z0-9-]{0,199}$/i.test(handle)) return;
    return {
      handle,
      url: `https://${host}/products/${handle}`,
      ...(variantId ? { variantId } : {}),
    };
  } catch {
    return;
  }
}

async function readDetail(
  fetcher: Fetcher,
  target: { handle: string; url: string },
  productId: string,
) {
  const response = await fetcher(`${target.url}.js`, {
    redirect: "error",
    signal: AbortSignal.timeout(6500),
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    await response.body?.cancel();
    return null;
  }
  const body = await readCapped(response, 512_000);
  if (!body) return null;
  const parsed = detail.safeParse(JSON.parse(body));
  if (
    !parsed.success ||
    String(parsed.data.id) !== productId ||
    parsed.data.handle.toLowerCase() !== target.handle.toLowerCase() ||
    parsed.data.price_min > parsed.data.price_max
  )
    return null;
  const currency = storeCurrency(response);
  if (!currency) return null;
  return { ...parsed.data, currency };
}

export function createStoreDetailLookup(fetcher: Fetcher) {
  return async (
    modelNumber: string,
    urlHint?: string,
  ): Promise<PriceSnapshot | null> => {
    const identity = storeIdentity(modelNumber);
    const source = identity?.source;
    const target =
      source && storeHandle(source.host, urlHint, identity.variantId);
    if (!identity || !source || !target) return null;
    try {
      const data = await readDetail(fetcher, target, identity.productId);
      if (!data) return null;
      const fetchedAt = Date.now();
      if (identity.variantId) {
        const selected = usableVariants(
          data.variants,
          data.currency,
        ).find((row) => row.id === identity.variantId);
        if (!selected) return null;
        const range = {
          min: selected.price,
          max: selected.price,
          currency: data.currency,
        };
        return storeSnapshot({
          title: data.title,
          host: source.host,
          url: `${target.url}?variant=${identity.variantId}`,
          store: {
            available: selected.available,
            price: range,
            ...(data.currency === "USD"
              ? { usd: { min: range.min, max: range.max } }
              : {}),
            fetchedAt,
            trackingKey: modelNumber,
            variant: {
              id: selected.id,
              title: selected.title,
              ...(selected.sku ? { sku: selected.sku } : {}),
            },
          },
        });
      }
      const range = {
        min: data.price_min / 100,
        max: data.price_max / 100,
        currency: data.currency,
      };
      return storeSnapshot({
        title: data.title,
        host: source.host,
        url: target.url,
        store: {
          available: data.available,
          price: range,
          ...(data.currency === "USD"
            ? { usd: { min: range.min, max: range.max } }
            : {}),
          fetchedAt,
          trackingKey: modelNumber,
        },
      });
    } catch {
      return null;
    }
  };
}

export function createStoreOptionsLookup(fetcher: Fetcher) {
  return async (
    modelNumber: string,
    urlHint?: string,
  ): Promise<StoreOptions | null> => {
    const identity = storeIdentity(modelNumber);
    const source = identity?.source;
    const target = source && storeHandle(source.host, urlHint);
    if (!identity || identity.variantId || !source || !target) return null;
    try {
      const data = await readDetail(fetcher, target, identity.productId);
      if (!data) return null;
      const variants = usableVariants(data.variants, data.currency);
      if (!variants.length) return null;
      return { fetchedAt: Date.now(), variants, currency: data.currency };
    } catch {
      return null;
    }
  };
}

const optionsCache = new Map<
  string,
  { until: number; value: StoreOptions }
>();
const optionsInFlight = new Map<string, Promise<StoreOptions | null>>();
const lookupStoreOptions = createStoreOptionsLookup((url, init) =>
  fetch(url, init),
);

export function fetchStoreOptions(modelNumber: string, urlHint?: string) {
  const key = `${modelNumber}|${urlHint ?? ""}`;
  const hit = optionsCache.get(key);
  if (hit && hit.until > Date.now()) return Promise.resolve(hit.value);
  const existing = optionsInFlight.get(key);
  if (existing) return existing;
  const job = lookupStoreOptions(modelNumber, urlHint)
    .then((result) => {
      if (result) {
        if (optionsCache.size >= 100) {
          const oldest = optionsCache.keys().next().value;
          if (oldest) optionsCache.delete(oldest);
        }
        optionsCache.set(key, { until: Date.now() + 120_000, value: result });
      }
      return result;
    })
    .finally(() => optionsInFlight.delete(key));
  optionsInFlight.set(key, job);
  return job;
}

export function clearStoreOptionsCacheForTests() {
  optionsCache.clear();
  optionsInFlight.clear();
}

export const fetchStoreDetail = createStoreDetailLookup((url, init) =>
  fetch(url, init),
);
export const searchStores = createStoreSearch((url, init) => fetch(url, init));
export const searchStoreModel = searchStores.model;
export const searchStoreSource = searchStores.source;
