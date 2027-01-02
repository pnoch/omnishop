import * as cheerio from "cheerio";
import { z } from "zod";
import {
  ebayHosts,
  regionalMarkets,
  type EbayMarket,
  usedOffers,
  usedPartsCategory,
  partIds,
  isRefurbished,
  type PartCondition,
  EBAY_SEARCH_LIMIT,
  type EbaySearchListing,
  type EbaySearchResult,
  type EbayShippingQuote,
} from "../shared/ebay-search";

const Money = z.object({
  value: z.string(),
  currency: z.string().regex(/^[A-Z]{3}$/),
});
const ShippingOption = z.object({
  shippingCost: Money.optional(),
  shippingCostType: z.string().optional(),
  shipToLocationUsedForEstimate: z
    .object({
      country: z.string().regex(/^[A-Za-z]{2}$/).optional(),
    })
    .optional(),
});
const SearchResponse = z.object({
  total: z.number().nonnegative().optional(),
  itemSummaries: z
    .array(
      z.object({
        itemWebUrl: z.string(),
        title: z.string(),
        itemLocation: z.object({ country: z.string().optional() }).optional(),
        price: Money.optional(),
        condition: z.string().optional(),
        image: z.object({ imageUrl: z.string() }).optional(),
        seller: z.object({ username: z.string() }).optional(),
        shippingOptions: z.array(ShippingOption).optional(),
      }),
    )
    .optional(),
});

function shippingFromOptions(
  options: z.infer<typeof ShippingOption>[] | undefined,
  itemCurrency: string | undefined,
  requestedDestination?: string,
) {
  const rows: {
    cost: number;
    currency: string;
    raw: string;
    type: EbayShippingQuote["type"];
    destination: string | null;
  }[] = [];
  for (const option of options ?? []) {
    const raw = option.shippingCost?.value.trim() ?? "";
    const cost = Number(raw);
    const currency = option.shippingCost?.currency;
    if (!raw || !Number.isFinite(cost) || cost < 0 || !currency) continue;
    const optionDestination =
      option.shipToLocationUsedForEstimate?.country?.toUpperCase();
    const destination =
      optionDestination && /^[A-Z]{2}$/.test(optionDestination)
        ? optionDestination
        : requestedDestination && /^[A-Z]{2}$/.test(requestedDestination)
          ? requestedDestination
          : null;
    const kind = option.shippingCostType?.toUpperCase();
    const type: EbayShippingQuote["type"] =
      kind === "FIXED"
        ? "fixed"
        : kind === "CALCULATED"
          ? "calculated"
          : "unknown";
    rows.push({
      cost,
      currency,
      raw,
      type,
      destination,
    });
  }
  if (!rows.length) return {};
  const sameCurrency = itemCurrency
    ? rows.filter((row) => row.currency === itemCurrency)
    : [];
  const chosen = sameCurrency.length
    ? [...sameCurrency].sort((a, b) => a.cost - b.cost)[0]!
    : rows[0]!;
  return {
    quote: {
      cost: chosen.cost,
      currency: chosen.currency,
      type: chosen.type,
      destination: chosen.destination,
    } satisfies EbayShippingQuote,
    text:
      chosen.cost === 0 ? "Free shipping" : `${chosen.raw} ${chosen.currency}`,
  };
}

type Environment = "production" | "sandbox";

function itemIdentity(
  raw: string,
  environment: Environment = "production",
  market: EbayMarket = "US",
): { itemId: string; url: string } | null {
  try {
    const url = new URL(raw, `https://${ebayHosts[market]}`);
    // Sandbox itemWebUrl values are `http://www.sandbox.ebay.com/itm/...`.
    // Production must stay https-only.
    const protocolOk =
      url.protocol === "https:" ||
      (environment === "sandbox" && url.protocol === "http:");
    const hosts =
      environment === "sandbox"
        ? ["www.sandbox.ebay.com", "sandbox.ebay.com"]
        : [ebayHosts[market], ebayHosts[market].slice(4)];
    if (
      !protocolOk ||
      url.username ||
      url.password ||
      url.port ||
      !hosts.includes(url.hostname)
    )
      return null;
    if (url.searchParams.get("var")) return null;
    const match = url.pathname.match(/^\/itm\/(?:[^/]+\/)?([1-9]\d{0,19})\/?$/);
    const itemId = match?.[1];
    if (!itemId) return null;
    const base =
      environment === "sandbox"
        ? "https://www.sandbox.ebay.com"
        : "https://www.ebay.com";
    return { itemId, url: `${base}/itm/${itemId}` };
  } catch {
    return null;
  }
}

function imageUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (url.hostname === "i.ebayimg.com" ||
        url.hostname.endsWith(".ebayimg.com"))
      ? url.href
      : null;
  } catch {
    return null;
  }
}

export function mapEbaySearchResponse(
  raw: unknown,
  options: {
    environment?: Environment;
    market?: EbayMarket;
    shipToCountry?: string;
  } = {},
): EbaySearchResult {
  const parsed = SearchResponse.safeParse(raw);
  if (!parsed.success) return { kind: "unavailable", reason: "unreadable" };
  const environment = options.environment ?? "production";
  const listings: EbaySearchListing[] = [];
  const seen = new Set<string>();
  for (const item of parsed.data.itemSummaries ?? []) {
    const identity = itemIdentity(item.itemWebUrl, environment, options.market);
    if (!identity || seen.has(identity.itemId) || !item.title.trim()) continue;
    seen.add(identity.itemId);
    const price = Number(item.price?.value);
    const validPrice = Number.isFinite(price) && price > 0;
    const currency = validPrice ? (item.price?.currency ?? null) : null;
    const shipping = shippingFromOptions(
      item.shippingOptions,
      currency ?? undefined,
      options.shipToCountry,
    );
    listings.push({
      ...identity,
      title: item.title.trim(),
      imageUrl: imageUrl(item.image?.imageUrl),
      ...(options.market && environment === "production"
        ? {
            market: options.market,
            regionalUrl: `https://${ebayHosts[options.market]}/itm/${identity.itemId}`,
          }
        : {}),
      ...(item.itemLocation?.country
        ? { country: item.itemLocation.country }
        : {}),
      price: validPrice ? price : null,
      currency,
      condition: item.condition ?? null,
      seller: item.seller?.username ?? null,
      shipping: shipping.text ?? null,
      ...(shipping.quote ? { shippingQuote: shipping.quote } : {}),
    });
    if (listings.length === EBAY_SEARCH_LIMIT) break;
  }
  if (listings.length) return { kind: "results", source: "api", listings };
  return parsed.data.total === 0
    ? { kind: "empty", source: "api" }
    : { kind: "unavailable", reason: "unreadable" };
}

function pageShippingQuote(
  text: string | null,
  itemCurrency: string | null,
) {
  if (!text) return;
  const trimmed = text.trim();
  if (/^free (?:delivery|shipping)\b/i.test(trimmed))
    return {
      cost: 0,
      currency: itemCurrency ?? "USD",
      type: "unknown",
      destination: null,
    } satisfies EbayShippingQuote;
  const match = trimmed.match(
    /^(?:\+)?(?:\s*)(US\s*\$|USD|THB|฿)\s*([\d,]+(?:\.\d{1,2})?)\s*(?:delivery|shipping)\b/i,
  );
  if (!match) return;
  const amount = Number(match[2]?.replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount < 0) return;
  return {
    cost: amount,
    currency: /^US|USD/i.test(match[1] ?? "") ? "USD" : "THB",
    type: "unknown",
    destination: null,
  } satisfies EbayShippingQuote;
}

export function parseEbaySearchPage(html: string): EbaySearchResult {
  const $ = cheerio.load(html);
  if (
    /pardon our interruption|verify you're human|access denied|error page/i.test(
      $("title").text(),
    ) ||
    $("#captcha_form, #challenge-form").length
  )
    return { kind: "unavailable", reason: "blocked" };
  const listings: EbaySearchListing[] = [];
  const seen = new Set<string>();
  $(".s-card, .s-item").each((_index, node) => {
    if (listings.length >= EBAY_SEARCH_LIMIT) return;
    const card = $(node);
    const title = card
      .find(".s-card__title, .s-item__title")
      .first()
      .text()
      .replace(/Opens in a new window or tab/gi, "")
      .replace(/^(?:New Listing|SPONSORED|Sponsored)\s*/i, "")
      .trim();
    if (!title || /^shop on ebay$/i.test(title)) return;
    const identity = itemIdentity(
      card.find('a[href*="/itm/"]').first().attr("href") ?? "",
    );
    if (!identity || seen.has(identity.itemId)) return;
    seen.add(identity.itemId);
    const text = card
      .find(".s-card__price, .s-item__price")
      .first()
      .text()
      .trim();
    const priceMatch = text.match(
      /^(US\s*\$|USD|THB|฿)\s*([\d,]+(?:\.\d{1,2})?)$/,
    );
    const amount = priceMatch ? Number(priceMatch[2]?.replace(/,/g, "")) : NaN;
    const price = Number.isFinite(amount) && amount > 0 ? amount : null;
    const currency =
      price === null
        ? null
        : /^US|USD/.test(priceMatch?.[1] ?? "")
          ? "USD"
          : "THB";
    const attributes = card
      .find(
        ".s-card__attribute-row, .s-card__subtitle, .s-card__footer--row, .s-item__subtitle .SECONDARY_INFO",
      )
      .map((_i, element) => $(element).text().trim())
      .get();
    const condition =
      attributes.find(
        (text) =>
          isRefurbished(text) ||
          /^(brand new|new|pre-owned|used|open box|for parts or not working)$/i.test(
            text,
          ),
      ) ?? null;
    const shipping =
      card
        .find(".s-card__shipping, .s-item__shipping, .s-item__logisticsCost")
        .first()
        .text()
        .trim() ||
      attributes.find((text) =>
        /^(?:\+)?(?:THB|US\s*\$|USD|฿)[\d,.\s]+(?:delivery|shipping)\b|^free (?:delivery|shipping)\b/i.test(
          text,
        ),
      ) ||
      null;
    const seller =
      card
        .find(".s-card__seller, .s-item__seller-info-text")
        .first()
        .text()
        .trim() ||
      attributes.find((text) => /\d+(?:\.\d+)?% positive/i.test(text)) ||
      null;
    const shippingQuote = pageShippingQuote(shipping, currency);
    listings.push({
      ...identity,
      title,
      price,
      currency,
      imageUrl: imageUrl(card.find("img").first().attr("src")),
      condition,
      seller,
      shipping,
      ...(shippingQuote ? { shippingQuote } : {}),
    });
  });
  if (listings.length) return { kind: "results", source: "browser", listings };
  const noResults = $(
    ".srp-save-null-search, .srp-river-results--null, .srp-controls__count-heading",
  ).text();
  return /(?:\b0 results\b|no results found|no exact matches found)/i.test(
    noResults,
  )
    ? { kind: "empty", source: "browser" }
    : { kind: "unavailable", reason: "unreadable" };
}

interface Dependencies {
  worldwide?: boolean;
  fetch: typeof fetch;
  render: (url: string) => Promise<string>;
  clientId?: string;
  clientSecret?: string;
  // Sandbox keysets are only valid against the sandbox hosts, so the endpoint
  // has to follow the keyset environment.
  environment?: "production" | "sandbox";
}

export function createEbaySearch(deps: Dependencies) {
  const apiHost =
    deps.environment === "sandbox"
      ? "https://api.sandbox.ebay.com"
      : "https://api.ebay.com";
  // eBay blocks the public search page in production, so a fallback render
  // burns ~20s and returns nothing. After one blocked response, fail fast for a
  // few minutes before trying again.
  const BLOCKED_COOLDOWN_MS = 5 * 60_000;
  let browserBlockedUntil = 0;
  let token: { value: string; until: number } | null = null;
  let tokenPending: Promise<string> | null = null;
  const cache = new Map<string, { result: EbaySearchResult; until: number }>();
  const pending = new Map<string, Promise<EbaySearchResult>>();
  let active = 0;

  async function accessToken(): Promise<string> {
    if (token && token.until > Date.now()) return token.value;
    if (tokenPending) return tokenPending;
    tokenPending = (async () => {
      const res = await deps.fetch(`${apiHost}/identity/v1/oauth2/token`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Basic ${Buffer.from(`${deps.clientId}:${deps.clientSecret}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "client_credentials",
          scope: "https://api.ebay.com/oauth/api_scope",
        }).toString(),
      });
      if (!res.ok) throw new Error("credentials");
      const body = z
        .object({
          access_token: z.string().min(1),
          expires_in: z.number().positive(),
        })
        .parse(await res.json());
      token = {
        value: body.access_token,
        until: Date.now() + Math.max(0, body.expires_in - 60) * 1000,
      };
      return body.access_token;
    })();
    try {
      return await tokenPending;
    } finally {
      tokenPending = null;
    }
  }

  async function run(
    query: string,
    options: {
      force?: boolean;
      usedParts?: boolean;
      partCondition?: PartCondition;
      shipToCountry?: string;
    } = {},
  ): Promise<EbaySearchResult> {
    const environment = deps.environment ?? "production";
    const shipToCountry = options.shipToCountry?.toUpperCase();
    const destination =
      shipToCountry && /^[A-Z]{2}$/.test(shipToCountry)
        ? shipToCountry
        : undefined;
    if (deps.clientId && deps.clientSecret) {
      try {
        const bearer = await accessToken();
        const params = new URLSearchParams({
          q: query,
          limit: String(EBAY_SEARCH_LIMIT),
        });
        const filters: string[] = [];
        if (options.usedParts) {
          params.set("category_ids", usedPartsCategory);
          filters.push(
            `conditionIds:{${partIds(options.partCondition).join("|")}}`,
          );
        }
        if (destination) filters.push(`deliveryCountry:${destination}`);
        if (filters.length) params.set("filter", filters.join(","));
        const browse = async (
          market: EbayMarket,
        ): Promise<EbaySearchResult> => {
          const res = await deps.fetch(
            `${apiHost}/buy/browse/v1/item_summary/search?${params}`,
            {
              redirect: "error",
              signal: AbortSignal.timeout(15000),
              headers: {
                Authorization: `Bearer ${bearer}`,
                "X-EBAY-C-MARKETPLACE-ID": `EBAY_${market}`,
                ...(destination
                  ? {
                      "X-EBAY-C-ENDUSERCTX": `contextualLocation=${encodeURIComponent(`country=${destination}`)}`,
                    }
                  : {}),
              },
            },
          );
          if (res.status === 401) token = null;
          if (res.ok) {
            return mapEbaySearchResponse(await res.json(), {
              environment,
              market,
              ...(destination ? { shipToCountry: destination } : {}),
            });
          }
          return {
            kind: "unavailable",
            reason:
              res.status === 401 || res.status === 403
                ? "credentials"
                : res.status === 429
                  ? "busy"
                  : "network",
          };
        };
        if (deps.worldwide && environment === "production") {
          const markets: EbayMarket[] = ["US", ...regionalMarkets];
          const responses = await Promise.allSettled(markets.map(browse));
          const unavailableMarkets: EbayMarket[] = [];
          let stopExpansion = false;
          let failure: Extract<EbaySearchResult, { kind: "unavailable" }> = {
            kind: "unavailable",
            reason: "network",
          };
          const groups: EbaySearchListing[][] = [];
          for (const [index, response] of responses.entries()) {
            if (
              response.status === "rejected" ||
              response.value.kind === "unavailable"
            ) {
              unavailableMarkets.push(markets[index]);
              if (
                response.status === "fulfilled" &&
                response.value.kind === "unavailable"
              ) {
                failure = response.value;
                if (["credentials", "busy", "blocked"].includes(failure.reason))
                  stopExpansion = true;
              }
              continue;
            }
            const result = options.usedParts
              ? usedOffers(response.value, options.partCondition)
              : response.value;
            if (result.kind === "results") groups.push(result.listings);
          }
          // Interleave before applying the cap so one full page cannot hide other regions.
          const byId = new Map<string, EbaySearchListing>();
          for (let i = 0; i < EBAY_SEARCH_LIMIT; i++)
            for (const group of groups) {
              const item = group[i];
              if (
                item &&
                !byId.has(item.itemId) &&
                byId.size < EBAY_SEARCH_LIMIT
              )
                byId.set(item.itemId, item);
            }
          if (byId.size)
            return {
              kind: "results",
              source: "api",
              listings: [...byId.values()],
              unavailableMarkets,
              ...(stopExpansion ? { stopExpansion: true } : {}),
            };
          if (!unavailableMarkets.length)
            return { kind: "empty", source: "api" };
          return failure;
        }
        const result = await browse("US");
        if (
          environment === "sandbox" ||
          result.kind !== "unavailable" ||
          result.reason === "busy" ||
          (options.usedParts && result.reason === "credentials")
        )
          return result;
      } catch (error) {
        // Public browser fallback does not use account credentials, but it must
        // only run against production.
        if (environment === "sandbox" || deps.worldwide) {
          return {
            kind: "unavailable",
            reason:
              error instanceof Error && error.message === "credentials"
                ? "credentials"
                : "network",
          };
        }
      }
    } else if (environment === "sandbox") {
      return { kind: "unavailable", reason: "not_configured" };
    }
    if (!options.force && Date.now() < browserBlockedUntil) {
      return { kind: "unavailable", reason: "blocked" };
    }
    try {
      const params = new URLSearchParams({ _nkw: query, _ipg: "25" });
      if (options.usedParts) {
        params.set("_sacat", usedPartsCategory);
        params.set(
          "LH_ItemCondition",
          partIds(options.partCondition).join("|"),
        );
      }
      const result = parseEbaySearchPage(
        await deps.render(`https://www.ebay.com/sch/i.html?${params}`),
      );
      if (result.kind === "unavailable" && result.reason === "blocked") {
        browserBlockedUntil = Date.now() + BLOCKED_COOLDOWN_MS;
      }
      return result;
    } catch {
      return { kind: "unavailable", reason: "network" };
    }
  }

  return async (
    rawQuery: string,
    options: {
      force?: boolean;
      usedParts?: boolean;
      partCondition?: PartCondition;
      shipToCountry?: string;
    } = {},
  ): Promise<EbaySearchResult> => {
    const query = rawQuery.trim();
    const destination = options.shipToCountry?.trim().toUpperCase();
    const shipToCountry =
      destination && /^[A-Z]{2}$/.test(destination) ? destination : undefined;
    const key = JSON.stringify([
      options.usedParts ? (options.partCondition ?? "used") : null,
      query.toLowerCase(),
      shipToCountry ?? null,
    ]);
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return hit.result;
    const existing = pending.get(key);
    if (existing) return existing;
    if (active >= 2) return { kind: "unavailable", reason: "busy" };
    active++;
    const operation = run(query, { ...options, shipToCountry })
      .then((response) => {
        const result = options.usedParts
          ? usedOffers(response, options.partCondition)
          : response;
        if (result.kind !== "unavailable") {
          if (cache.size >= 100) cache.delete(cache.keys().next().value ?? "");
          cache.set(key, { result, until: Date.now() + 300000 });
        }
        return result;
      })
      .finally(() => {
        active--;
        pending.delete(key);
      });
    pending.set(key, operation);
    return operation;
  };
}

export const searchEbay = createEbaySearch({
  worldwide: process.env.EBAY_WORLDWIDE === "1",
  fetch: (...args) => fetch(...args),
  clientId: process.env.EBAY_CLIENT_ID,
  clientSecret: process.env.EBAY_CLIENT_SECRET,
  environment:
    process.env.EBAY_ENVIRONMENT === "sandbox" ? "sandbox" : "production",
  render: async (url) => {
    const { fetchWithBrowser } = await import("../lib/scrapers/browser");
    return fetchWithBrowser(url, {
      timeoutMs: 20000,
      waitForSelector: ".s-card, .s-item",
      publicSession: true,
    });
  },
});
