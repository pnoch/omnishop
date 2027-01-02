import { convertPrice } from "./currency";
import {
  comparisonItemFromGroup,
  type ComparisonAvailability,
  type ComparisonBuildContext,
} from "./product-comparison";
import type { ProductGroup } from "./grouped-search";

export const SAVED_SEARCH_SNAPSHOTS_KEY = "saved_search_snapshots";
const MAX_SNAPSHOTS = 16;

export interface SearchSnapshotItem {
  id: string;
  title: string;
  source: string;
  price: number | null;
  currency: string;
  availability: ComparisonAvailability;
}

export interface SavedSearchSnapshot {
  savedSearchId: string;
  checkedAt: number;
  items: SearchSnapshotItem[];
}

export type SearchChangeStatus =
  | "new"
  | "cheaper"
  | "more_expensive"
  | "sold_out"
  | "available"
  | "unchanged";

export interface SearchResultChange {
  id: string;
  title: string;
  source: string;
  status: SearchChangeStatus;
  previousPrice: number | null;
  currentPrice: number | null;
  currency: string;
}

export interface SavedSearchChangeSummary {
  savedSearchId: string;
  checkedAt: number;
  previousCheckedAt: number;
  total: number;
  counts: Record<SearchChangeStatus, number>;
  changes: SearchResultChange[];
}

export function snapshotSearchResults(
  groups: ProductGroup[],
  context: ComparisonBuildContext,
  savedSearchId: string,
  now = Date.now(),
): SavedSearchSnapshot {
  const items: SearchSnapshotItem[] = [];
  const seen = new Set<string>();
  for (const group of groups) {
    const item = comparisonItemFromGroup(group, context, now);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    const convertedPrice =
      item.price !== null && item.currency
        ? convertPrice(item.price, item.currency, item.displayCurrency)
        : null;
    const effective =
      item.deliveredTotal !== null ? item.deliveredTotal : convertedPrice;
    items.push({
      id: item.id,
      title: item.title,
      source: item.source,
      price:
        effective !== null && Number.isFinite(effective)
          ? Math.round(effective * 100) / 100
          : null,
      currency: item.displayCurrency,
      availability: item.availability,
    });
  }
  return { savedSearchId, checkedAt: now, items };
}

export function compareSearchSnapshots(
  previous: SavedSearchSnapshot,
  current: SavedSearchSnapshot,
): SavedSearchChangeSummary {
  const prior = new Map(previous.items.map((item) => [item.id, item]));
  const counts: Record<SearchChangeStatus, number> = {
    new: 0,
    cheaper: 0,
    more_expensive: 0,
    sold_out: 0,
    available: 0,
    unchanged: 0,
  };
  const changes: SearchResultChange[] = [];
  for (const item of current.items) {
    const older = prior.get(item.id);
    let status: SearchChangeStatus = "unchanged";
    if (!older) {
      status = "new";
    } else if (
      older.availability !== "out_of_stock" &&
      item.availability === "out_of_stock"
    ) {
      status = "sold_out";
    } else if (
      older.availability === "out_of_stock" &&
      item.availability === "in_stock"
    ) {
      status = "available";
    } else if (
      older.price !== null &&
      item.price !== null &&
      Math.abs(older.price - item.price) >= 0.01
    ) {
      status = item.price < older.price ? "cheaper" : "more_expensive";
    }
    counts[status] += 1;
    changes.push({
      id: item.id,
      title: item.title,
      source: item.source,
      status,
      previousPrice: older?.price ?? null,
      currentPrice: item.price,
      currency: item.currency,
    });
  }
  return {
    savedSearchId: current.savedSearchId,
    checkedAt: current.checkedAt,
    previousCheckedAt: previous.checkedAt,
    total: current.items.length,
    counts,
    changes,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSnapshot(
  value: unknown,
  savedSearchId: string,
): SavedSearchSnapshot | undefined {
  if (!isRecord(value)) return;
  const checkedAt =
    typeof value.checkedAt === "number" && Number.isFinite(value.checkedAt)
      ? value.checkedAt
      : 0;
  if (!Array.isArray(value.items)) return;
  const items: SearchSnapshotItem[] = [];
  const seen = new Set<string>();
  for (const raw of value.items) {
    if (!isRecord(raw)) continue;
    const id = typeof raw.id === "string" ? raw.id : "";
    const title = typeof raw.title === "string" ? raw.title : "";
    const source = typeof raw.source === "string" ? raw.source : "";
    if (!id || !title || seen.has(id)) continue;
    const price =
      typeof raw.price === "number" && Number.isFinite(raw.price)
        ? raw.price
        : null;
    const currency =
      typeof raw.currency === "string" && /^[A-Z]{3}$/.test(raw.currency)
        ? raw.currency
        : "USD";
    const availability: ComparisonAvailability =
      raw.availability === "in_stock" ||
      raw.availability === "out_of_stock" ||
      raw.availability === "unknown"
        ? raw.availability
        : "unknown";
    seen.add(id);
    items.push({
      id,
      title: title.slice(0, 300),
      source,
      price,
      currency,
      availability,
    });
  }
  if (!checkedAt) return;
  return { savedSearchId, checkedAt, items };
}

export function parseSavedSearchSnapshots(
  raw: string | null,
): Record<string, SavedSearchSnapshot> {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!isRecord(parsed)) return {};
  const entries: [string, SavedSearchSnapshot][] = [];
  for (const [id, value] of Object.entries(parsed)) {
    const snapshot = parseSnapshot(value, id);
    if (snapshot) entries.push([id, snapshot]);
  }
  return Object.fromEntries(
    entries
      .sort((a, b) => b[1].checkedAt - a[1].checkedAt)
      .slice(0, MAX_SNAPSHOTS),
  );
}

export function storeSnapshot(
  snapshots: Record<string, SavedSearchSnapshot>,
  snapshot: SavedSearchSnapshot,
): Record<string, SavedSearchSnapshot> {
  const next = { ...snapshots, [snapshot.savedSearchId]: snapshot };
  const entries = Object.values(next).sort((a, b) => b.checkedAt - a.checkedAt);
  return Object.fromEntries(
    entries.slice(0, MAX_SNAPSHOTS).map((entry) => [entry.savedSearchId, entry]),
  );
}

export function removeSnapshot(
  snapshots: Record<string, SavedSearchSnapshot>,
  savedSearchId: string,
) {
  const next = { ...snapshots };
  delete next[savedSearchId];
  return next;
}
