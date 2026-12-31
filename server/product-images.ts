import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import * as cheerio from "cheerio";
import { productImages, watchlistItems } from "../drizzle/schema";
import { PRODUCT_CATALOG } from "../shared/src/catalog.js";
import { DISTRIBUTORS } from "../shared/src/distributors.js";
import { storeHosts } from "../shared/store-search";
import { PRODUCT_IMAGE_SOURCES } from "../shared/src/product-image-sources.js";
import { getDb } from "./db";
import { fetchWithTimeout } from "./fetch-timeout";
import {
  canServeThumbnail,
  imageSourceHash,
  normalizeThumbnailWidth,
  purgeOrphanedThumbnails,
  thumbnailPath,
} from "./image-thumbnail";
import { isValidStorageKey } from "./_core/storageProxy";
import { generateImage } from "./_core/imageGeneration";
import { tryConsumeBudget } from "./spend-budget";
import { isBlockedUrl } from "./product-parse";

type CatalogProduct = (typeof PRODUCT_CATALOG)[number];

const memoryImages = new Map<string, string>();
const inFlight = new Map<string, Promise<ProductImage | null>>();
// No-DB mode (local dev, tests) has no watchlist table to consult, so bound the
// fallback instead of letting every user-added product accumulate forever.
const MEMORY_IMAGE_MAX = 500;

function rememberMemoryImage(productId: string, url: string): void {
  memoryImages.delete(productId);
  memoryImages.set(productId, url);
  while (memoryImages.size > MEMORY_IMAGE_MAX) {
    const oldest = memoryImages.keys().next().value;
    if (!oldest) break;
    memoryImages.delete(oldest);
  }
}

export interface ProductImage {
  imageUrl: string;
  thumbnailUrl?: string;
}

export async function getProductImage(
  productId: string,
  sourceUrls?: string[],
  thumbWidth?: number,
): Promise<ProductImage | null> {
  const key = `${productId}|${sourceUrls?.join("|") ?? ""}|${thumbWidth ?? 0}`;
  const existing = inFlight.get(key);
  if (existing) return existing;

  const promise = getProductImageInner(productId, sourceUrls, thumbWidth);
  inFlight.set(key, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(key);
  }
}

async function getProductImageInner(
  productId: string,
  sourceUrls?: string[],
  thumbWidth?: number,
): Promise<ProductImage | null> {
  let imageUrl = await readCached(productId);

  if (!imageUrl) {
    const product = PRODUCT_CATALOG.find((p) => p.id === productId);

    // Reviewed manufacturer pages first: they remain valid when distributor
    // links rot or return search/404 pages.
    const curated = PRODUCT_IMAGE_SOURCES[productId];
    if (curated?.length) {
      imageUrl = await resolveDistributorImages(curated, product, true);
    }

    // Then the product pages supplied by the client (validated against the
    // distributor allowlist and the page title).
    if (!imageUrl && sourceUrls?.length) {
      imageUrl = await resolveDistributorImages(sourceUrls, product);
    }

    if (!imageUrl && product) {
      // Budget is checked only on the billable generation path.
      if (tryConsumeBudget("images.get")) {
        imageUrl = await generateImageForProduct(product);
      }
    }

    if (imageUrl) await writeCached(productId, imageUrl);
  }

  if (!imageUrl) return null;
  // Cached values and page metadata predate the SSRF checks below, so gate the
  // final fetch/thumbnail path as well. Generated images are stored as
  // `/storage/<key>` (relative by design), so validate the key rather than
  // rejecting every non-absolute URL.
  if (imageUrl.startsWith("/storage/")) {
    if (!isValidStorageKey(imageUrl.slice("/storage/".length))) return null;
  } else if (isBlockedUrl(imageUrl)) {
    return null;
  }
  if (!thumbWidth || !canServeThumbnail(imageUrl)) return { imageUrl };
  // The thumbnail is generated lazily by /api/thumb on first use; resolving a
  // URL here keeps images.get off the Sharp/CPU path.
  return {
    imageUrl,
    thumbnailUrl: thumbnailPath(
      productId,
      normalizeThumbnailWidth(thumbWidth),
      imageSourceHash(imageUrl),
    ),
  };
}

const DISTRIBUTOR_HOSTS = new Set(
  DISTRIBUTORS.flatMap((distributor) => {
    if (!distributor.website) return [];
    try {
      return [new URL(distributor.website).hostname.replace(/^www\./i, "").toLowerCase()];
    } catch {
      return [];
    }
  }),
);

const RETAIL_HOSTS = new Set(
  Object.values(storeHosts)
    .flat()
    .map((host) => host.replace(/^www\./i, "").toLowerCase()),
);

/** Only product pages on known distributor or retailer hosts may be fetched. */
export function isAllowedImageSource(sourceUrl: string): boolean {
  try {
    const url = new URL(sourceUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    const distributor = [...DISTRIBUTOR_HOSTS].some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`),
    );
    const retail = [...RETAIL_HOSTS].some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`),
    );
    if (!distributor && !retail) return false;
    if (retail && !distributor) {
      const variant = url.search.match(/^\?variant=([1-9]\d{0,15})$/);
      return (
        /^\/products\/[a-z0-9][a-z0-9-]*\/?$/i.test(url.pathname) &&
        !url.hash &&
        (!url.search ||
          (!!variant && Number.isSafeInteger(Number(variant[1]))))
      );
    }
    return true;
  } catch {
    return false;
  }
}

/** Pull the social/product image from a distributor product page. */
export function extractProductImageUrl(
  html: string,
  pageUrl: string,
): string | null {
  try {
    const $ = cheerio.load(html);
    const raw =
      $('meta[property="og:image:secure_url"]').attr("content") ||
      $('meta[property="og:image"]').attr("content") ||
      $('meta[name="og:image"]').attr("content") ||
      $('meta[name="twitter:image"]').attr("content") ||
      $('link[rel="image_src"]').attr("href");
    if (!raw) return null;
    const resolved = new URL(raw.trim(), pageUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return null;
    }
    // A trusted page can still advertise an internal target as its og:image.
    if (isBlockedUrl(resolved.toString())) return null;
    // A successful page can still advertise a site logo as its social image.
    // Those are not product photos; leave the card on the placeholder.
    if (
      /(?:logo|sprite|favicon|placeholder|default[-_]?image|header|banner|avatar)/i.test(
        resolved.pathname,
      )
    ) {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function pageMatchesProduct(
  html: string,
  product: CatalogProduct | undefined,
): boolean {
  if (!product) return true;
  try {
    const $ = cheerio.load(html);
    const heading = [
      $("title").first().text(),
      $('meta[property="og:title"]').attr("content"),
      $("h1").first().text(),
    ]
      .filter(Boolean)
      .join(" ");
    const normalize = (value: string) =>
      value.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const haystack = normalize(heading);
    return [product.modelNumber, product.name]
      .filter(Boolean)
      .map(normalize)
      .filter((needle) => needle.length >= 4)
      .some((needle) => haystack.includes(needle));
  } catch {
    return false;
  }
}

async function resolveDistributorImages(
  sourceUrls: string[],
  product: CatalogProduct | undefined,
  trusted = false,
): Promise<string | null> {
  for (const sourceUrl of sourceUrls) {
    if (!trusted && !isAllowedImageSource(sourceUrl)) continue;
    try {
      const response = await fetchWithTimeout(
        sourceUrl,
        {
          headers: {
            accept: "text/html,application/xhtml+xml",
            "user-agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
          },
          redirect: "follow",
        },
        15_000,
      );
      if (!response.ok) continue;
      const finalUrl = response.url || sourceUrl;
      // `redirect: "follow"` could leave the distributor host entirely.
      if (isBlockedUrl(finalUrl)) continue;
      if (!trusted && !isAllowedImageSource(finalUrl)) continue;
      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("text/html") && !contentType.includes("xhtml")) {
        continue;
      }
      const html = await response.text();
      if (!trusted && !pageMatchesProduct(html, product)) continue;
      const image = extractProductImageUrl(html, finalUrl);
      if (image) return image;
    } catch {
      // Try the next product page.
    }
  }
  return null;
}

async function readCached(productId: string): Promise<string | null> {
  const db = await getDb();
  if (!db) {
    return memoryImages.get(productId) ?? null;
  }
  try {
    const rows = await db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, productId))
      .limit(1);
    return rows.length > 0 ? rows[0]!.imageUrl : null;
  } catch (e) {
    // A DB blip must not turn a cache read into a 500: fall back to the
    // in-process copy so the caller still gets an answer.
    console.warn("[Images] DB read failed; using memory cache", e);
    return memoryImages.get(productId) ?? null;
  }
}

/**
 * The resolved image URL without any discovery, generation, or network work.
 * Used by the thumbnail route so an image request can never spend budget.
 */
export async function readCachedProductImageUrl(
  productId: string,
): Promise<string | null> {
  return readCached(productId);
}

async function writeCached(productId: string, url: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    rememberMemoryImage(productId, url);
    return;
  }
  try {
    await db
      .insert(productImages)
      .values({ productId, imageUrl: url })
      .onDuplicateKeyUpdate({ set: { imageUrl: url } });
  } catch (e) {
    // The image is already paid for; a failed write must not discard it.
    console.warn("[Images] DB write failed; keeping memory copy", e);
    rememberMemoryImage(productId, url);
  }
}

function buildImagePrompt(product: { name: string; category: string }): string {
  return `A ${product.name} ${product.category.toLowerCase()}, product photo, clean background, high detail`;
}

async function generateImageForProduct(
  product: CatalogProduct,
): Promise<string | null> {
  try {
    const result = await Promise.race([
      generateImage({ prompt: buildImagePrompt(product) }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Image generation timeout")), 15_000),
      ),
    ]);
    return result.url ?? null;
  } catch {
    return null;
  }
}

export async function listProductsMissingImage(): Promise<string[]> {
  const allIds = PRODUCT_CATALOG.map((p) => p.id);
  if (allIds.length === 0) return [];
  const db = await getDb();
  if (!db) {
    return allIds.filter((id) => !memoryImages.has(id));
  }
  const rows = await db
    .select({ productId: productImages.productId })
    .from(productImages)
    .where(inArray(productImages.productId, allIds));
  const existing = new Set(rows.map((r: { productId: string }) => r.productId));
  return allIds.filter((id) => !existing.has(id));
}

/** Memory-fallback size for the ops status snapshot. */
export function imageCacheEntryCount(): number {
  return memoryImages.size;
}

export async function clearImagesForTests(): Promise<void> {
  memoryImages.clear();
  inFlight.clear();
  // DB-backed test runs share one schema, so the memory clear alone would let
  // a row written by an earlier test serve a later one.
  const db = await getDb();
  if (!db) return;
  try {
    await db.delete(productImages);
  } catch (e) {
    console.warn("[Images] Failed to clear test rows", e);
  }
}

// Rows are keyed by productId and the catalog is the durable set, but users
// can add products outside it and those images are resolved from their listing
// pages. Keep a non-catalog row while any live watchlist item still references
// it; drop it once nothing does (the catalog check keeps a product removed from
// the catalog from lingering forever). Called from the warmer tick.
export async function purgeOrphanedImages(): Promise<void> {
  const ids = PRODUCT_CATALOG.map((p) => p.id);
  if (ids.length === 0) return;
  const db = await getDb();
  // No server database: watchlists live on the client, so there is no reliable
  // reference to consult. The in-memory map is LRU-bounded instead.
  if (!db) return;
  try {
    await db.delete(productImages).where(
      and(
        notInArray(productImages.productId, ids),
        sql`NOT EXISTS (
          SELECT 1 FROM ${watchlistItems}
          WHERE ${watchlistItems.productId} = ${productImages.productId}
            AND ${watchlistItems.deletedAtMs} IS NULL
        )`,
      ),
    );
  } catch (e) {
    // A blip here must not abort the rest of the warmer tick.
    console.warn("[Images] Failed to purge orphaned rows", e);
  }
  // Thumbnails are keyed by product, so rows for a dropped image follow it.
  await purgeOrphanedThumbnails();
}
