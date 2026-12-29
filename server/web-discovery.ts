import { isIP } from "node:net";
import { z } from "zod";
import type { SearchOffer, WebDiscovery, WebLink } from "../shared/web-discovery";
import { tryConsumeBudget, BUDGETS } from "./spend-budget";
import { CURRENCIES } from "../shared/src/currency";
import { shoppingQuery } from "../shared/src/shopping-query";
import { PRODUCT_CATALOG } from "../shared/src/catalog";
import { getDistributorById } from "../shared/src/distributors";
import { PRICE_SNAPSHOT_TTL_MS, isPlausiblePrice } from "../shared/const";
import { listCachedInStock } from "./price-cache";
import { balticProductUrl, checkBalticOffer } from "./merchant-offer";

const responseSchema = z.object({
  web: z.object({ results: z.array(z.unknown()) }),
});
const entry = z.object({
  url: z.string().max(2048),
  title: z.string().max(1000),
  product: z.unknown().optional(),
});

const productSchema = z.object({
  type: z.literal("Product"),
  name: z.string().trim().min(1).max(500),
  offers: z
    .array(
      z.object({
        url: z.string().max(2048),
        price: z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/),
        priceCurrency: z.string(),
      }),
    )
    .length(1),
});
function listedPrice(value: unknown, url: string) {
  const parsed = productSchema.safeParse(value);
  if (!parsed.success) return;
  const offer = parsed.data.offers[0];
  const price = Number(offer.price);
  if (
    offer.url.split("#")[0] === url &&
    CURRENCIES.includes(offer.priceCurrency) &&
    isPlausiblePrice(price)
  )
    return { price, currency: offer.priceCurrency };
}

function results(body: unknown, query: string): WebDiscovery {
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success) return { kind: "unavailable" };
  const rows = parsed.data.web.results;
  if (!rows.length) return { kind: "empty" };
  const links: WebLink[] = [];
  const seen = new Set<string>();
  for (const row of rows.slice(0, 10)) {
    const value = entry.safeParse(row);
    if (!value.success || !URL.canParse(value.data.url)) continue;
    const url = new URL(value.data.url);
    const host = url.hostname;
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      isIP(host) ||
      !/^([a-z0-9-]+\.)+[a-z]{2,63}$/.test(host) ||
      /\.(local|internal|localhost|lan|home|test|invalid)$/.test(host)
    )
      continue;
    url.hash = "";
    const title = value.data.title
      .replace(/<[^>]*>/g, "")
      .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
      .trim()
      .slice(0, 180);
    if (!title || seen.has(url.href)) continue;
    seen.add(url.href);
    const listed = listedPrice(value.data.product, url.href);
    links.push({ title, url: url.href, host, ...(listed ? { listed } : {}) });
  }
  const terms = shoppingQuery(query)
    .terms.toLowerCase()
    .split(" ")
    .filter(Boolean);
  function score(link: WebLink) {
    const words = link.title.toLowerCase().split(/[^\p{L}\p{N}+._/-]+/u);
    return terms.reduce(
      (n, t) => n + (words.includes(t) ? (/\d/.test(t) ? 10 : 1) : 0),
      0,
    );
  }
  links.sort((a, b) => score(b) - score(a));
  return links.length
    ? { kind: "results", links: links.slice(0, 6) }
    : { kind: "unavailable" };
}

export function createWebDiscovery({
  key,
  spend,
  fetcher,
}: {
  key: string | undefined;
  spend: () => boolean;
  fetcher: (url: string, init: RequestInit) => Promise<Response>;
}) {
  const pending = new Map<string, Promise<WebDiscovery>>();
  async function request(q: string, token: string): Promise<WebDiscovery> {
    try {
      const response = await fetcher(
        "https://api.search.brave.com/res/v1/web/search",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
          headers: {
            "Content-Type": "application/json",
            "X-Subscription-Token": token,
          },
          body: JSON.stringify({
            q,
            country: "ALL",
            spellcheck: false,
            text_decorations: false,
            result_filter: ["web"],
            count: 10,
            safesearch: "moderate",
          }),
        },
      );
      if (response.status === 429) return { kind: "limit" };
      if (!response.ok) return { kind: "unavailable" };
      return results(await response.json(), q);
    } catch {
      return { kind: "unavailable" };
    }
  }
  return async (query: string): Promise<WebDiscovery> => {
    if (!key?.trim()) return { kind: "disabled" };
    const current = pending.get(query);
    if (current) return current;
    if (pending.size >= 5 || !spend()) return { kind: "limit" };
    const job = request(query, key.trim()).finally(() => pending.delete(query));
    pending.set(query, job);
    return job;
  };
}

const braveSearch = createWebDiscovery({
  key:
    BUDGETS["products.searchWeb"].limit > 0
      ? process.env.BRAVE_SEARCH_API_KEY
      : undefined,
  spend: () => tryConsumeBudget("products.searchWeb"),
  fetcher: (url, init) => fetch(url, init),
});

function exactProduct(query: string) {
  const terms = shoppingQuery(query).terms.toLowerCase();
  const matches = PRODUCT_CATALOG.filter((p) =>
    [p.modelNumber, p.name, `${p.brand} ${p.modelNumber}`].some(
      (s) => s.toLowerCase() === terms,
    ),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export async function recentOffers({
  modelNumber,
  id: productId,
  category,
}: (typeof PRODUCT_CATALOG)[number]): Promise<SearchOffer[]> {
  const now = Date.now();
  const rows = await listCachedInStock(now, PRICE_SNAPSHOT_TTL_MS, modelNumber);
  return rows.flatMap((row): SearchOffer[] => {
    const seller = getDistributorById(row.distributorId);
    if (
      !seller ||
      row.modelNumber !== modelNumber ||
      row.currency !== seller.currency ||
      !isPlausiblePrice(row.price) ||
      !(row.fetchedAt <= now && now - row.fetchedAt < PRICE_SNAPSHOT_TTL_MS) ||
      !URL.canParse(row.url)
    )
      return [];
    const url = new URL(row.url);
    if (
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password ||
      url.hostname.replace(/^www\./, "") !==
        new URL(seller.website).hostname.replace(/^www\./, "")
    )
      return [];
    return [{ ...row, stockStatus: "in_stock", productId, category }];
  });
}

export async function searchWeb(query: string): Promise<WebDiscovery> {
  const match = exactProduct(query);
  if (!match) return braveSearch(query);
  const [web, cached] = await Promise.all([
    braveSearch(query),
    recentOffers(match).catch(() => []),
  ]);
  const link =
    web.kind === "results"
      ? web.links.find((l) => balticProductUrl(l.url))
      : undefined;
  if (!link) return cached.length ? { ...web, offers: cached } : web;
  const live = await checkBalticOffer(link.url, match.modelNumber).catch(
    () => null,
  );
  const offers = cached.filter((o) => o.distributorId !== "balticnetworks-us");
  if (!live) return { ...web, offers };
  offers.push({ ...live, category: match.category, productId: match.id });
  return {
    ...web,
    offers,
    ...(web.kind === "results"
      ? { links: web.links.filter((l) => l !== link) }
      : {}),
  };
}
