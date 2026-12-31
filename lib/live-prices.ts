import { SAMPLE_LISTINGS } from "./sample-data";
import {
  PRICE_HISTORY_DAYS,
  PRICE_SNAPSHOT_TTL_MS,
  isPlausiblePrice,
} from "@/shared/const";
import { appendPricePoint, mergePriceHistory } from "@/lib/price-history";
import { resolvePrice } from "@/lib/price-source";
import { isFreshPriceSnapshot } from "@/lib/price-freshness";
import { isMarketplaceKey } from "@/shared/marketplace-url";
import type { SearchOffer } from "@/shared/web-discovery";
import type {
  DistributorListing,
  PricePoint,
  ServerPriceResult,
} from "@/lib/types";

export { PRICE_HISTORY_DAYS };
export const PRICE_STALE_TIME_MS = 60_000;

export type ConnectionStatus =
  | "connected"
  | "signed-out"
  | "offline"
  | "local";

export function deriveConnectionStatus(args: {
  reachable: boolean;
  isAuthenticated: boolean;
  configured: boolean;
}): ConnectionStatus {
  if (!args.configured) return "local";
  if (!args.reachable) return "offline";
  return args.isAuthenticated ? "connected" : "signed-out";
}

export function applyServerPrice(
  listing: DistributorListing,
  serverResult: ServerPriceResult | null,
): DistributorListing {
  if (!serverResult || listing.priceSource === "manual") return listing;
  const mergedHistory = mergePriceHistory(
    listing.priceHistory,
    serverResult.history,
    PRICE_HISTORY_DAYS,
  );
  const snapshot = serverResult.snapshot;
  // A stale snapshot is still useful for history, but must never be
  // presented as a just-checked price.
  if (!isFreshPriceSnapshot(snapshot)) {
    return { ...listing, priceHistory: mergedHistory };
  }
  const checkedAt = new Date(Math.min(snapshot.fetchedAt, Date.now())).toISOString();
  const snapshotPoint: PricePoint = {
    date: checkedAt,
    price: snapshot.price,
    currency: snapshot.currency,
    stockStatus: snapshot.stockStatus,
  };
  return {
    ...listing,
    price: snapshot.price,
    currency: snapshot.currency,
    stockStatus: snapshot.stockStatus,
    expectedDate: snapshot.expectedDate,
    url: snapshot.url,
    lastChecked: checkedAt,
    priceHistory: appendPricePoint(
      mergedHistory,
      snapshotPoint,
      PRICE_HISTORY_DAYS,
    ),
  };
}

type ListingTarget = DistributorListing | Pick<DistributorListing, "distributorId" | "productId" | "url">;

export function listingTargets(productId: string, listings: DistributorListing[]): ListingTarget[] {
  const targets: ListingTarget[] = [...listings];
  for (const { distributorId, url } of SAMPLE_LISTINGS[productId] ?? []) {
    if (!listings.some(l => l.distributorId === distributorId)) {
      targets.push({ productId, distributorId, url });
    }
  }
  return targets;
}

export function composeLiveListings(
  seeds: ListingTarget[],
  results: (ServerPriceResult | null)[],
): DistributorListing[] {
  return seeds.flatMap((seed, i) => {
    const result = results[i] ?? null;
    if ("price" in seed) return applyServerPrice(seed, result);
    const snapshot = result?.snapshot;
    if (!isFreshPriceSnapshot(snapshot)) return [];
    return applyServerPrice({
      ...seed,
      price: snapshot.price,
      currency: snapshot.currency,
      stockStatus: snapshot.stockStatus,
      lastChecked: new Date(snapshot.fetchedAt).toISOString(),
      priceHistory: [],
    }, result);
  });
}

export function cachedOffersToListings(
  offers: SearchOffer[],
  productId: string,
  now = Date.now(),
): DistributorListing[] {
  const rows: DistributorListing[] = [];
  const seen = new Set<string>();
  for (const offer of offers) {
    if (
      offer.productId !== productId ||
      offer.stockStatus !== "in_stock" ||
      !isPlausiblePrice(offer.price) ||
      !(offer.fetchedAt <= now && now - offer.fetchedAt < PRICE_SNAPSHOT_TTL_MS) ||
      seen.has(offer.distributorId)
    )
      continue;
    seen.add(offer.distributorId);
    const checkedAt = new Date(Math.min(offer.fetchedAt, now)).toISOString();
    rows.push({
      productId,
      distributorId: offer.distributorId,
      price: offer.price,
      currency: offer.currency,
      stockStatus: "in_stock",
      ...(offer.expectedDate ? { expectedDate: offer.expectedDate } : {}),
      ...(offer.taxRate != null ? { taxRate: offer.taxRate } : {}),
      url: offer.url,
      lastChecked: checkedAt,
      priceHistory: [
        {
          date: checkedAt,
          price: offer.price,
          currency: offer.currency,
          stockStatus: "in_stock",
        },
      ],
    });
  }
  return rows;
}

export function mergeListingsByDistributor(
  ...groups: (DistributorListing[] | undefined)[]
): DistributorListing[] {
  const merged = new Map<string, DistributorListing>();
  for (const group of groups)
    for (const listing of group ?? []) {
      const current = merged.get(listing.distributorId);
      if (
        !current ||
        Date.parse(listing.lastChecked) > Date.parse(current.lastChecked)
      )
        merged.set(listing.distributorId, listing);
    }
  return [...merged.values()];
}

export function deriveListingQueries(
  modelNumber: string,
  listings: ListingTarget[],
) {
  return listings.map((listing) => ({
    enabled: !("priceSource" in listing && listing.priceSource === "manual") && !isMarketplaceKey(modelNumber),
    queryKey: ["price", listing.distributorId, modelNumber] as const,
    queryFn: () => resolvePrice(listing.distributorId, modelNumber, listing.url),
    staleTime: PRICE_STALE_TIME_MS,
    retry: 1,
  }));
}
