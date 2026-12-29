import type { DistributorListing } from "./types";

export const PREVIEW_LIMIT = 10;

type Preview = { id: string; listings?: Pick<DistributorListing, "stockStatus">[] };

function previewStockScore({ listings = [] }: Preview): number {
  return listings.filter((l) => l.stockStatus === "in_stock").length * 10 + listings.length;
}

export function sortPreviewByStock<T extends Preview>(items: T[]): T[] {
  return [...items].sort((a, b) => previewStockScore(b) - previewStockScore(a));
}
