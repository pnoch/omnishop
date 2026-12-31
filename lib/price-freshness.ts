import type { DistributorListing, PriceSnapshot } from "./types";
import { PRICE_SNAPSHOT_TTL_MS } from "@/shared/const";

export function currentStoreListing(
  listing: DistributorListing,
  now = Date.now(),
) {
  if (!listing.distributorId.startsWith("retail-")) return true;
  const at = Date.parse(listing.lastChecked);
  return (
    listing.currency === "USD" && at <= now && now - at < PRICE_SNAPSHOT_TTL_MS
  );
}

/**
 * True when a server snapshot is fresh enough to present as a current price.
 * Stale snapshots are still useful for history merging, but must never be
 * stamped as just-checked. Slightly future-dated snapshots (clock skew) are
 * treated as fresh.
 */
export function isFreshPriceSnapshot(
  snapshot: PriceSnapshot | null | undefined,
  now: number = Date.now(),
): snapshot is PriceSnapshot {
  if (!snapshot) return false;
  if (!Number.isFinite(snapshot.fetchedAt)) return false;
  return now - snapshot.fetchedAt < PRICE_SNAPSHOT_TTL_MS;
}
