import { expect, it } from "vitest";
import { createStorage } from "../lib/storage";
import {
  addSavedSearch,
  createSavedSearch,
  parseSavedSearches,
  removeSavedSearch,
  SAVED_SEARCHES_KEY,
  savedSearchLabel,
} from "../lib/saved-searches";
import { emptySearchFilters } from "../lib/search-filters";

it("normalizes saved search filters, catalog filters and currency", () => {
  const saved = createSavedSearch(
    {
      query: "  24 port   switch  ",
      displayCurrency: "thb",
      filters: {
        ...emptySearchFilters(),
        minPrice: " 50 ",
        maxPrice: "x".repeat(30),
        availableOnly: true,
        condition: "used",
        country: "TH",
        source: "store:levoit.ca",
        shipping: "free",
      },
      catalog: {
        category: " Switch ",
        brand: " MikroTik ",
        tagIds: [" tag-1 ", "tag-1", "", "x".repeat(130)],
        tagMatchMode: "all",
      },
    },
    1234,
  );
  expect(saved).toMatchObject({
    query: "24 port switch",
    displayCurrency: "THB",
    savedAt: 1234,
    filters: {
      minPrice: "50",
      maxPrice: "",
      availableOnly: true,
      condition: "used",
      country: "TH",
      source: "store:levoit.ca",
      shipping: "free",
    },
    catalog: {
      category: "Switch",
      brand: "MikroTik",
      tagIds: ["tag-1"],
      tagMatchMode: "all",
    },
  });
  expect(savedSearchLabel(saved!)).toBe("24 port switch · 9 filters");
  expect(createSavedSearch({ query: "  ", filters: emptySearchFilters() })).toBeUndefined();
  const bad = createSavedSearch({
    query: "camera",
    displayCurrency: "XYZ",
    filters: {
      minPrice: 123 as never,
      maxPrice: "10",
      availableOnly: false,
      condition: "broken" as never,
      country: "th",
      source: "s".repeat(201),
      shipping: "broken" as never,
    },
  });
  expect(bad?.displayCurrency).toBe("USD");
  expect(bad?.filters).toMatchObject({
    minPrice: "",
    maxPrice: "10",
    availableOnly: false,
    condition: "any",
    country: null,
    source: null,
    shipping: "any",
  });
  expect(bad && savedSearchLabel(bad)).toBe("camera · 1 filter");
});

it("deduplicates saved setups, caps eight and removes by id", () => {
  const first = createSavedSearch(
    { query: "camera", filters: emptySearchFilters() },
    1,
  )!;
  const second = createSavedSearch(
    {
      query: "camera",
      filters: { ...emptySearchFilters(), condition: "new" },
    },
    2,
  )!;
  expect(
    addSavedSearch([first], { ...first, savedAt: 10 }).map((s) => s.savedAt),
  ).toEqual([10]);
  const list = [first, second].reduce(
    (items, item) => addSavedSearch(items, item),
    [] as typeof first[],
  );
  expect(list.map((item) => item.id)).toEqual([second.id, first.id]);
  expect(removeSavedSearch(list, first.id)).toEqual([second]);
  const many = Array.from({ length: 10 }, (_, i) =>
    createSavedSearch(
      {
        query: `query ${i}`,
        filters: emptySearchFilters(),
      },
      i + 1,
    )!,
  ).reduce((items, item) => addSavedSearch(items, item), [] as typeof first[]);
  expect(many).toHaveLength(8);
  expect(many[0]?.query).toBe("query 9");
});

it("parses saved searches safely and ignores duplicates or malformed records", () => {
  const valid = createSavedSearch(
    {
      query: "drip kettle",
      displayCurrency: "GBP",
      filters: { ...emptySearchFilters(), country: "GB" },
    },
    1,
  )!;
  expect(
    parseSavedSearches(
      JSON.stringify([
        valid,
        { ...valid, savedAt: 2 },
        null,
        { query: "" },
        { query: "bad", filters: "nope", catalog: [] },
      ]),
    ),
  ).toEqual([
    valid,
    expect.objectContaining({
      query: "bad",
      filters: emptySearchFilters(),
      catalog: {
        category: null,
        brand: null,
        tagIds: [],
        tagMatchMode: "any",
      },
    }),
  ]);
  expect(parseSavedSearches("not json")).toEqual([]);
  expect(parseSavedSearches(JSON.stringify({ query: "x" }))).toEqual([]);
});

it("persists saved searches, removes them and clears them with account data", async () => {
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
  const saved = await db.saveSearch({
    query: "coffee maker",
    filters: { ...emptySearchFilters(), condition: "new", country: "US" },
    displayCurrency: "USD",
    catalog: {
      category: "coffee maker",
      brand: "Fellow",
      tagIds: ["tag-1"],
      tagMatchMode: "any",
    },
  });
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({
    query: "coffee maker",
    filters: { condition: "new", country: "US" },
    catalog: { category: "coffee maker", brand: "Fellow" },
  });
  const again = await db.saveSearch({
    query: "coffee maker",
    filters: { ...emptySearchFilters(), shipping: "free" },
    displayCurrency: "USD",
  });
  expect(again).toHaveLength(2);
  expect(again[0]?.filters.shipping).toBe("free");
  const removed = await db.removeSavedSearch(saved[0]!.id);
  expect(removed).toHaveLength(1);
  expect(removed[0]?.filters.shipping).toBe("free");
  await db.clearAccountData();
  expect(await db.getSavedSearches()).toEqual([]);
  expect(map.has(SAVED_SEARCHES_KEY)).toBe(false);
});
