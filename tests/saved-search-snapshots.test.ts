import { expect, it } from "vitest";
import { createStorage } from "../lib/storage";
import {
  compareSearchSnapshots,
  parseSavedSearchSnapshots,
  removeSnapshot,
  SAVED_SEARCH_SNAPSHOTS_KEY,
  snapshotSearchResults,
  storeSnapshot,
  type SavedSearchSnapshot,
  type SearchSnapshotItem,
} from "../lib/saved-search-snapshots";
import type { ProductGroup } from "../lib/grouped-search";

const home = { shipToCountry: "TH", displayCurrency: "USD" };

it("builds compact result snapshots from current search groups", () => {
  const groups: ProductGroup[] = [
    {
      kind: "ebay",
      id: "ebay:1",
      offers: [],
      item: {
        itemId: "1",
        title: "Camera",
        url: "https://www.ebay.com/itm/1",
        imageUrl: null,
        price: 100,
        currency: "USD",
        condition: "Used",
        seller: "yard",
        shipping: null,
        country: "US",
        market: "US",
      },
    },
    {
      kind: "link",
      id: "store:levoit.ca:retail-levoit-ca-air-purifier-1",
      offers: [],
      item: {
        title: "Levoit Purifier",
        host: "levoit.ca",
        url: "https://levoit.ca/products/p",
        store: {
          available: false,
          trackingKey: "retail-levoit-ca-air-purifier-1",
          fetchedAt: 10,
          price: { min: 100, max: 100, currency: "CAD" },
        },
      },
    },
  ];
  const snapshot = snapshotSearchResults(
    groups,
    { home, budget: "", costs: {} },
    "saved-1",
    500,
  );
  expect(snapshot).toMatchObject({
    savedSearchId: "saved-1",
    checkedAt: 500,
  });
  expect(snapshot.items).toEqual([
    {
      id: "ebay:1",
      title: "Camera",
      source: "eBay US",
      price: 100,
      currency: "USD",
      availability: "in_stock",
    },
    {
      id: "store:levoit.ca:retail-levoit-ca-air-purifier-1",
      title: "Levoit Purifier",
      source: "levoit.ca",
      price: 73.53,
      currency: "USD",
      availability: "out_of_stock",
    },
  ]);
});

function snapshotItem(
  id: string,
  price: number | null,
  availability: SearchSnapshotItem["availability"] = "in_stock",
): SearchSnapshotItem {
  return {
    id,
    title: id,
    source: "store",
    price,
    currency: "USD",
    availability,
  };
}

it("marks new, cheaper, more expensive, sold-out, available-again and unchanged results", () => {
  const previous: SavedSearchSnapshot = {
    savedSearchId: "s",
    checkedAt: 100,
    items: [
      snapshotItem("unchanged", 10),
      snapshotItem("cheaper", 20),
      snapshotItem("pricier", 30),
      snapshotItem("sold", 40),
      snapshotItem("back", 50, "out_of_stock"),
      snapshotItem("gone", 60),
    ],
  };
  const current: SavedSearchSnapshot = {
    savedSearchId: "s",
    checkedAt: 200,
    items: [
      snapshotItem("unchanged", 10),
      snapshotItem("cheaper", 15),
      snapshotItem("pricier", 35),
      snapshotItem("sold", 40, "out_of_stock"),
      snapshotItem("back", 50, "in_stock"),
      snapshotItem("new", 5),
    ],
  };
  const summary = compareSearchSnapshots(previous, current);
  expect(summary).toMatchObject({
    savedSearchId: "s",
    checkedAt: 200,
    previousCheckedAt: 100,
    total: 6,
    counts: {
      new: 1,
      cheaper: 1,
      more_expensive: 1,
      sold_out: 1,
      available: 1,
      unchanged: 1,
    },
  });
  expect(
    summary.changes.find((change) => change.id === "cheaper"),
  ).toMatchObject({
    status: "cheaper",
    previousPrice: 20,
    currentPrice: 15,
    currency: "USD",
  });
  expect(
    summary.changes.find((change) => change.id === "new"),
  ).toMatchObject({ status: "new", previousPrice: null, currentPrice: 5 });
});

it("parses, stores, prunes and removes snapshots safely", () => {
  const first: SavedSearchSnapshot = {
    savedSearchId: "s1",
    checkedAt: 100,
    items: [snapshotItem("a", 10)],
  };
  const second: SavedSearchSnapshot = {
    savedSearchId: "s2",
    checkedAt: 200,
    items: [snapshotItem("b", 15)],
  };
  const stored = storeSnapshot({ s1: first }, second);
  expect(Object.keys(stored)).toEqual(["s2", "s1"]);
  expect(Object.keys(removeSnapshot(stored, "s1"))).toEqual(["s2"]);
  expect(
    parseSavedSearchSnapshots(
      JSON.stringify({
        s1: first,
        bad: { checkedAt: 1, items: "nope" },
        empty: { checkedAt: 0, items: [] },
      }),
    ),
  ).toEqual({ s1: first });
  expect(parseSavedSearchSnapshots("bad")).toEqual({});
  const many = Object.fromEntries(
    Array.from({ length: 20 }, (_, i) => [
      `id${i}`,
      {
        savedSearchId: `id${i}`,
        checkedAt: i + 1,
        items: [snapshotItem(`item${i}`, i + 1)],
      },
    ]),
  );
  const parsedMany = parseSavedSearchSnapshots(JSON.stringify(many));
  expect(Object.keys(parsedMany)).toHaveLength(16);
  expect(parsedMany.id0).toBeUndefined();
  expect(parsedMany.id19).toBeDefined();
});

it("persists saved-search snapshots and clears them with account data", async () => {
  const map = new Map<string, string>();
  const db = createStorage({
    getItem: async (key) => map.get(key) ?? null,
    setItem: async (key, value) => {
      map.set(key, value);
    },
    removeItem: async (key) => {
      map.delete(key);
    },
    multiRemove: async (keys) => {
      keys.forEach((key) => map.delete(key));
    },
  });
  const snapshot: SavedSearchSnapshot = {
    savedSearchId: "s1",
    checkedAt: 100,
    items: [snapshotItem("a", 10)],
  };
  await db.saveSavedSearchSnapshot(snapshot);
  expect(await db.getSavedSearchSnapshot("s1")).toEqual(snapshot);
  await db.removeSavedSearchSnapshot("s1");
  expect(await db.getSavedSearchSnapshot("s1")).toBeNull();
  await db.saveSavedSearchSnapshot(snapshot);
  await db.clearAccountData();
  expect(await db.getSavedSearchSnapshot("s1")).toBeNull();
  expect(map.has(SAVED_SEARCH_SNAPSHOTS_KEY)).toBe(false);
});
