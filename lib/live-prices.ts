import { SAMPLE_LISTINGS } from "./sample-data";
import { PRICE_HISTORY_DAYS } from "@/shared/const";
import { appendPricePoint, mergePriceHistory } from "@/lib/price-history";
import { resolvePrice } from "@/lib/price-source";
import { isFreshPriceSnapshot } from "@/lib/price-freshness";
import { isMarketplaceKey } from "@/shared/marketplace-url";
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

export function deriveListingQueries(
  modelNumber: string,
  listings: ListingTarget[],
) {
  return listings.map((listing) => ({
    enabled: !("priceSource" in listing && listing.priceSource === "manual") && !isMarketplaceKey(modelNumber),
    queryKey: ["price", listing.distributorId, modelNumber] as const,
    queryFn: () => resolvePrice(listing.distributorId, modelNumber),
    staleTime: PRICE_STALE_TIME_MS,
    retry: 1,
  }));
}
