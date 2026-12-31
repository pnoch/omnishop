import { z } from "zod";
import { isPlausiblePrice } from "../shared/const";
import {
  storeCategory,
  storeHosts,
  storeSources,
  type StoreCategory,
} from "../shared/store-search";
import type { WebLink } from "../shared/web-discovery";
import { readCapped } from "./product-parse";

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
async function lookup(
  host: string,
  category: StoreCategory,
  fetcher: Fetcher,
): Promise<WebLink[]> {
  const params = new URLSearchParams({
    q: category,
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
  const body = await readCapped(response, 512_000);
  if (!body) return [];
  const data = feed.parse(JSON.parse(body));
  const currencies = response.headers
    .getSetCookie()
    .filter((c) => /^cart_currency=/i.test(c));
  const dollars =
    currencies.length === 1 && /^cart_currency=USD(?:;|$)/.test(currencies[0]);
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
    if (
      storeCategory(title) !== category ||
      /\b(?:replacement|clips?|filters?|bags?|brushes|spare|accessories|cases?|covers?|for use with|compatible with)\b/i.test(
        title,
      )
    )
      continue;
    const min = price.safeParse(price_min),
      max = price.safeParse(price_max);
    const usd =
      dollars && min.success && max.success && min.data <= max.data
        ? { min: min.data, max: max.data }
        : undefined;
    links.set(handle, {
      title,
      host,
      url: `https://${host}/products/${handle}`,
      store: {
        available,
        image: thumbnail(image),
        usd,
        fetchedAt,
        trackingKey:
          source && parsed.data.id && usd
            ? source.prefix + parsed.data.id
            : undefined,
      },
    });
  }
  return [...links.values()];
}

export function createStoreSearch(fetcher: Fetcher) {
  // Fixed categories bound both cache size and the number of concurrent requests.
  const cache = new Map<
    StoreCategory,
    { until: number; job: Promise<WebLink[]> }
  >();
  return (category: StoreCategory) => {
    const hit = cache.get(category);
    if (hit && hit.until > Date.now()) return hit.job;
    const job = Promise.all(
      storeHosts[category].map((host) =>
        lookup(host, category, fetcher).catch(() => []),
      ),
    ).then((lists) =>
      lists
        .flatMap((list) => list.map((row, rank) => ({ row, rank })))
        .sort((a, b) => a.rank - b.rank)
        .map((entry) => entry.row),
    );
    cache.set(category, { until: Date.now() + 120_000, job });
    return job;
  };
}
export const searchStores = createStoreSearch((url, init) => fetch(url, init));
