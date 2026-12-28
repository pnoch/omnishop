import { z } from "zod";
import { createPlainFetch } from "../lib/scrapers/plain-fetch";
import { createRrrCookieJar } from "./rrr-cookies";
import {
  RRR_SEARCH_MAX,
  rrrSearchUrl,
  type RrrSearchListing,
  type RrrSearchResult,
} from "../shared/rrr-search";

export { rrrSearchUrl };

const CACHE_TTL_MS = 5 * 60_000;
const BLOCKED_COOLDOWN_MS = 2 * 60_000;
const CURRENCY = /^[A-Z]{3}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{4,199}$/;

const Money = z.object({
  amount: z.string(),
  currency: z.object({ currencyCode: z.string().regex(CURRENCY) }),
});

const Node = z.object({
  url: z.string().min(1),
  slug: z.string().min(1),
  quality: z.string(),
  price: Money.nullable().optional(),
  priceEur: Money.nullable().optional(),
  warranty: z
    .object({ numberOfDays: z.number().int().positive() })
    .nullable()
    .optional(),
  category: z.object({ name: z.string() }).optional(),
  images: z.array(z.object({ url: z.string() })).optional(),
  partNumbers: z
    .array(z.object({ number: z.string(), __typename: z.string().optional() }))
    .optional(),
  vehicle: z
    .object({
      description: z.string().optional(),
      model: z
        .object({
          name: z.string().optional(),
          series: z
            .object({
              manufacturer: z
                .object({ name: z.string().optional() })
                .optional(),
            })
            .optional(),
        })
        .optional(),
      attributes: z
        .array(z.object({ type: z.string(), value: z.string() }))
        .optional(),
    })
    .optional(),
  seller: z
    .object({
      title: z.string().optional(),
      name: z.string().optional(),
      country: z
        .object({
          name: z.string().optional(),
          IsoAlpha2: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
  availability: z.string().optional(),
});

function cleanText(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function nextFlightText(html: string): string {
  const chunks: string[] = [];
  for (const match of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) {
    const content = match[1]!.trim();
    if (!content.startsWith("self.__next_f.push(")) continue;
    const start = content.indexOf("(");
    const end = content.lastIndexOf(")");
    if (start < 0 || end <= start) continue;
    try {
      const parsed: unknown = JSON.parse(content.slice(start + 1, end));
      if (Array.isArray(parsed) && typeof parsed[1] === "string") {
        chunks.push(parsed[1]);
      }
    } catch {
      // Ignore malformed streaming chunks so other valid chunks can still be read.
    }
  }
  return chunks.join("");
}

function objectAt(text: string, start: number): unknown {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
    } else if (char === '"') {
      inString = true;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, index + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function searchProducts(
  flight: string,
): { totalCount: number; edges: { node?: unknown }[] } | null {
  for (const match of flight.matchAll(/\{"searchProducts":/g)) {
    const parsed = objectAt(flight, match.index!);
    if (!parsed || typeof parsed !== "object") continue;
    const candidate = (parsed as { searchProducts?: unknown }).searchProducts;
    if (!candidate || typeof candidate !== "object") continue;
    const value = candidate as { totalCount?: unknown; edges?: unknown };
    if (Array.isArray(value.edges)) {
      return {
        totalCount:
          typeof value.totalCount === "number" && value.totalCount >= 0
            ? value.totalCount
            : value.edges.length,
        edges: value.edges as { node?: unknown }[],
      };
    }
  }
  return null;
}

function mapNode(raw: unknown): RrrSearchListing | null {
  const parsed = Node.safeParse(raw);
  if (!parsed.success) return null;
  const node = parsed.data;
  if (node.quality !== "USED" || !SLUG.test(node.slug)) return null;

  let sourceUrl: URL;
  try {
    sourceUrl = new URL(node.url);
  } catch {
    return null;
  }
  const expectedPath = `/en/used-part/${node.slug}`;
  if (
    sourceUrl.protocol !== "https:" ||
    !["rrr.lt", "www.rrr.lt"].includes(sourceUrl.hostname) ||
    sourceUrl.pathname.replace(/\/$/, "") !== expectedPath
  )
    return null;

  const money = node.price ?? node.priceEur;
  const amount = money ? Number(money.amount) : Number.NaN;
  if (!money || !Number.isFinite(amount) || amount <= 0) return null;
  const currency = money.currency.currencyCode;

  let imageUrl: string | null = null;
  const image = node.images?.[0]?.url;
  if (image) {
    try {
      const parsedImage = new URL(image, "https://rrr.lt");
      if (
        parsedImage.protocol === "https:" &&
        (parsedImage.hostname === "rrr.lt" ||
          parsedImage.hostname.endsWith(".rrr.lt") ||
          parsedImage.hostname.endsWith(".ovoko.com"))
      ) {
        imageUrl = parsedImage.href;
      }
    } catch {
      imageUrl = null;
    }
  }

  const manufacturerNumber =
    node.partNumbers?.find(
      (part) => part.__typename === "ManufacturerPartNumber",
    )?.number ?? null;
  const visibleNumbers = [
    ...new Set(
      node.partNumbers
        ?.filter((part) => part.__typename === "VisiblePartNumber")
        .map((part) => part.number.trim())
        .filter(Boolean),
    ),
  ];
  const partNumber =
    manufacturerNumber ??
    visibleNumbers[0] ??
    node.partNumbers?.[0]?.number ??
    null;
  const vehicle = node.vehicle;
  const manufacturer = vehicle?.model?.series?.manufacturer?.name ?? "";
  const model = vehicle?.model?.name ?? "";
  const year =
    vehicle?.attributes?.find((attribute) => attribute.type === "YEARS")
      ?.value ?? "";
  const category = node.category?.name?.trim() || "Used car part";
  const vehicleTitle = [manufacturer, model].filter(Boolean).join(" ").trim();
  const title = `${vehicleTitle || "Used car part"} · ${category}${partNumber ? ` · ${partNumber}` : year ? ` · ${year}` : ""}`;
  const fitment = vehicle?.description
    ? cleanText(vehicle.description) || null
    : null;
  const country = node.seller?.country;

  return {
    source: "rrr",
    itemId: node.slug,
    title,
    url: `https://rrr.lt${expectedPath}`,
    imageUrl,
    price: amount,
    currency,
    condition: "Used",
    seller: node.seller?.title?.trim() || node.seller?.name?.trim() || null,
    sellerCountry:
      country?.IsoAlpha2?.toUpperCase().match(/^[A-Z]{2}$/)?.[0] ?? null,
    sellerCountryName: country?.name?.trim() || null,
    fitment,
    manufacturerNumber,
    visibleNumbers,
    partNumber,
    warrantyDays: node.warranty?.numberOfDays ?? null,
    availability: node.availability === "INSTANT" ? "instant" : "check",
  };
}

export function parseRrrSearchPage(html: string): RrrSearchResult {
  if (
    /<title>\s*(Just a moment|Attention Required|Access denied)/i.test(html) ||
    /Verify you are human/i.test(html)
  ) {
    return { kind: "unavailable", reason: "blocked" };
  }
  const flight = nextFlightText(html);
  if (!flight) return { kind: "unavailable", reason: "unreadable" };
  const result = searchProducts(flight);
  if (!result) return { kind: "unavailable", reason: "unreadable" };
  const listings: RrrSearchListing[] = [];
  for (const edge of result.edges) {
    const mapped = mapNode(edge.node);
    if (mapped) listings.push(mapped);
  }
  if (listings.length === 0) return { kind: "empty", source: "browser" };
  return {
    kind: "results",
    source: "browser",
    totalCount: result.totalCount,
    listings,
  };
}

export function createRrrSearch(deps: {
  render: (url: string) => Promise<string>;
}) {
  const cache = new Map<string, { result: RrrSearchResult; until: number }>();
  const pending = new Map<string, Promise<RrrSearchResult>>();
  let active = 0;
  let blockedUntil = 0;

  return async (
    rawPartNumber: string,
    options: { force?: boolean } = {},
  ): Promise<RrrSearchResult> => {
    const query = rawPartNumber.trim();
    if (
      query.length < 2 ||
      query.length > RRR_SEARCH_MAX ||
      /[\u0000-\u001f]|https?:\/\/|www\./i.test(query)
    ) {
      return { kind: "unavailable", reason: "unreadable" };
    }
    const key = query.toLowerCase();
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return hit.result;
    const existing = pending.get(key);
    if (existing) return existing;
    if (active >= 2) return { kind: "unavailable", reason: "busy" };
    active += 1;
    const operation = (async (): Promise<RrrSearchResult> => {
      if (!options.force && Date.now() < blockedUntil) {
        return { kind: "unavailable", reason: "blocked" };
      }
      try {
        const result = parseRrrSearchPage(
          await deps.render(rrrSearchUrl(query)),
        );
        if (result.kind === "unavailable" && result.reason === "blocked") {
          blockedUntil = Date.now() + BLOCKED_COOLDOWN_MS;
        }
        if (result.kind !== "unavailable") {
          if (cache.size >= 100) cache.delete(cache.keys().next().value ?? "");
          cache.set(key, { result, until: Date.now() + CACHE_TTL_MS });
        }
        return result;
      } catch {
        return { kind: "unavailable", reason: "network" };
      }
    })().finally(() => {
      active -= 1;
      pending.delete(key);
    });
    pending.set(key, operation);
    return operation;
  };
}

const plainFetch = createPlainFetch(createRrrCookieJar());
async function fetchRrrHtml(url: string): Promise<string> {
  const response = await plainFetch(url, {
    headers: {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-GB,en;q=0.9",
    },
  });
  const html = await response.text();
  if (
    response.status === 403 ||
    response.status === 429 ||
    /<title>\s*Just a moment/i.test(html)
  ) {
    const { renderWithBrowser } = await import("./browser-render");
    // Cold browser/Cloudflare setup can exceed the default 20s.
    return renderWithBrowser(url, 40_000);
  }
  if (!response.ok) throw new Error(`RRR HTTP ${response.status}`);
  return html;
}

export const searchRrr = createRrrSearch({ render: fetchRrrHtml });
