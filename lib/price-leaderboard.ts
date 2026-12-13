import type { Product } from "@/lib/types";
import { convertPrice } from "@/lib/currency";
import { formatPrice } from "@shared/currency";
import { getDistributorById } from "@shared/distributors";
import { isAutomaticProduct } from "./marketplace";

export interface PriceDrop {
  productId: string;
  productName: string;
  modelNumber: string;
  distributorId: string;
  distributorName: string;
  previousPrice: number;
  currentPrice: number;
  currency: string;
  dropPct: number;
  dropAbs: number;
  droppedAt: string;
}

/**
 * One row per product: the best distributor's drop, plus how many distributors
 * contributed. The full per-distributor rows stay in `drops` for callers that
 * need them.
 */
export interface DropGroup {
  productId: string;
  productName: string;
  modelNumber: string;
  best: PriceDrop;
  distributorCount: number;
  drops: PriceDrop[];
}

export type DropWindow = "24h" | "7d" | "30d";
export type DropSortBy = "pct" | "abs";

function windowMs(window: DropWindow): number {
  switch (window) {
    case "24h": return 24 * 60 * 60 * 1000;
    case "7d":  return 7 * 24 * 60 * 60 * 1000;
    case "30d": return 30 * 24 * 60 * 60 * 1000;
  }
}

function collectLocalDrops(
  products: Product[],
  window: DropWindow,
  displayCurrency: string,
): PriceDrop[] {
  const cutoff = Date.now() - windowMs(window);
  const drops: PriceDrop[] = [];

  for (const product of products) {
    if (!isAutomaticProduct(product)) continue;
    for (const listing of product.listings ?? []) {
      if (listing.priceSource === "manual") continue;
      const history = (listing.priceHistory ?? [])
        .filter((p) => !Number.isNaN(Date.parse(p.date)))
        .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

      if (history.length < 2) continue;

      const windowPoints = history.filter((p) => Date.parse(p.date) >= cutoff);
      if (windowPoints.length === 0) continue;

      const oldest = windowPoints[0];
      const newest = windowPoints[windowPoints.length - 1];

      const prevPrice = convertPrice(oldest.price, oldest.currency, displayCurrency);
      const currPrice = convertPrice(newest.price, newest.currency, displayCurrency);
      if (prevPrice == null || currPrice == null) continue;

      if (currPrice >= prevPrice) continue;

      const dropAbs = prevPrice - currPrice;
      const dropPct = prevPrice > 0 ? (dropAbs / prevPrice) * 100 : 0;

      drops.push({
        productId: product.id,
        productName: product.name ?? product.modelNumber,
        modelNumber: product.modelNumber,
        distributorId: listing.distributorId,
        distributorName:
          getDistributorById(listing.distributorId)?.name ??
          listing.distributorId,
        previousPrice: prevPrice,
        currentPrice: currPrice,
        currency: displayCurrency,
        dropPct,
        dropAbs,
        droppedAt: oldest.date,
      });
    }
  }

  const best = new Map<string, PriceDrop>();
  for (const drop of drops) {
    const key = `${drop.productId}:${drop.distributorId}`;
    const existing = best.get(key);
    if (!existing || drop.dropPct > existing.dropPct) {
      best.set(key, drop);
    }
  }
  return [...best.values()];
}

function sortDrops(drops: PriceDrop[], sortBy: DropSortBy): PriceDrop[] {
  return [...drops].sort((a, b) =>
    sortBy === "pct" ? b.dropPct - a.dropPct : b.dropAbs - a.dropAbs,
  );
}

export function computeLocalDrops(
  products: Product[],
  window: DropWindow,
  displayCurrency: string,
  sortBy: DropSortBy = "pct",
  limit = 20,
): PriceDrop[] {
  return sortDrops(
    collectLocalDrops(products, window, displayCurrency),
    sortBy,
  ).slice(0, limit);
}

/**
 * Groups per-distributor rows by product. Groups keep the selected sort; each
 * group's `best` is its highest-scoring row and `distributorCount` dedupes
 * distributors that happen to have multiple rows.
 */
export function groupDropsByProduct(
  drops: PriceDrop[],
  sortBy: DropSortBy,
): DropGroup[] {
  const grouped = new Map<string, PriceDrop[]>();
  for (const drop of drops) {
    const rows = grouped.get(drop.productId);
    if (rows) rows.push(drop);
    else grouped.set(drop.productId, [drop]);
  }

  const groups = [...grouped.values()].map((rows) => {
    const sorted = sortDrops(rows, sortBy);
    const best = sorted[0]!;
    return {
      productId: best.productId,
      productName: best.productName,
      modelNumber: best.modelNumber,
      best,
      distributorCount: new Set(rows.map((row) => row.distributorId)).size,
      drops: sorted,
    } satisfies DropGroup;
  });

  return groups.sort((a, b) =>
    sortBy === "pct"
      ? b.best.dropPct - a.best.dropPct
      : b.best.dropAbs - a.best.dropAbs,
  );
}

/**
 * Product-level local drops: group before applying the limit, so one product
 * with several distributor drops cannot crowd other products out.
 */
export function computeLocalDropGroups(
  products: Product[],
  window: DropWindow,
  displayCurrency: string,
  sortBy: DropSortBy = "pct",
  limit = 20,
): DropGroup[] {
  return groupDropsByProduct(
    collectLocalDrops(products, window, displayCurrency),
    sortBy,
  ).slice(0, limit);
}

// Sub-1% drops rounded to whole percent rendered as a nonsensical "−0%".
// Keep one decimal below 10% and fall back to "<0.1%" for near-zero drops.
export function formatDropPct(pct: number): string {
  const abs = Math.abs(pct);
  if (abs < 0.1) return "\u2212<0.1%";
  return `\u2212${abs < 10 ? abs.toFixed(1) : Math.round(abs)}%`;
}

export function buildDropShareText(
  drops: PriceDrop[],
  window: DropWindow,
  sortBy: DropSortBy,
): string {
  const windowLabel = { "24h": "24h", "7d": "7d", "30d": "30d" }[window];
  const sortLabel = sortBy === "pct" ? "%" : "$";
  const lines = groupDropsByProduct(drops, sortBy)
    .slice(0, 10)
    .map((group, i) => {
      const d = group.best;
      const pct = formatDropPct(d.dropPct);
      const abs = `\u2212${formatPrice(d.dropAbs, d.currency)}`;
      const more =
        group.distributorCount > 1
          ? ` +${group.distributorCount - 1} more`
          : "";
      return `${i + 1}. ${d.productName} (${d.distributorName}${more}) \u2014 ${formatPrice(d.previousPrice, d.currency)} \u2192 ${formatPrice(d.currentPrice, d.currency)} (${pct}, ${abs})`;
    });
  return `\ud83d\udcc9 Price Drops (${windowLabel}, by ${sortLabel})\n${lines.join("\n")}\n\nvia OmniShop`;
}
