import { expect, it } from "vitest";
import { createStorage } from "../lib/storage";
import {
  addComparisonItem,
  COMPARISON_ITEMS_KEY,
  comparisonItemFromGroup,
  comparisonItemFromSavedProduct,
  parseComparisonItems,
  removeComparisonItem,
  type ComparisonItem,
} from "../lib/product-comparison";
import type { ProductGroup } from "../lib/grouped-search";
import type { ComparisonSettings } from "../lib/search-offers";
import type { Product } from "../lib/types";

const now = Date.now();
const home: ComparisonSettings = {
  shipToCountry: "TH",
  displayCurrency: "USD",
  parcelEstimates: {
    '["TH","USD","retail-keychron-wireless-keyboard-1"]': {
      weight: "",
      quotes: {},
      sellerQuotes: { "retail-keychron:TH": "20" },
    },
  },
};

it("builds comparable items from eBay, direct-store, RRR and catalog groups", () => {
  const ebayGroup: ProductGroup = {
    kind: "ebay",
    id: "ebay:1",
    offers: [],
    item: {
      itemId: "1",
      title: "Used lamp 81150-06B60",
      url: "https://www.ebay.com/itm/1",
      imageUrl: null,
      price: 100,
      currency: "USD",
      condition: "Used",
      seller: "yard",
      shipping: "Free shipping",
      country: "US",
      market: "US",
      shippingQuote: {
        cost: 0,
        currency: "USD",
        type: "fixed",
        destination: "TH",
      },
    },
  };
  const ebay = comparisonItemFromGroup(
    ebayGroup,
    { home, budget: "", costs: {}, code: "81150-06B60" },
    now,
  )!;
  expect(ebay).toMatchObject({
    id: "ebay:1",
    kind: "ebay",
    title: "Used lamp 81150-06B60",
    source: "eBay US",
    price: 100,
    currency: "USD",
    deliveredTotal: 100,
    shippingState: "free",
    availability: "in_stock",
    availabilityLabel: "Active listing",
    condition: "Used",
    country: "US",
    destination: "TH",
    displayCurrency: "USD",
  });
  expect(ebay.evidence).toBe("OEM code in title · Fitment unverified");
  expect(ebay.deliveredLabel).toContain("to TH");

  const storeGroup: ProductGroup = {
    kind: "link",
    id: "store:www.keychron.com:retail-keychron-wireless-keyboard-1",
    offers: [],
    item: {
      title: "Wireless Keyboard",
      host: "www.keychron.com",
      url: "https://www.keychron.com/products/keychron-k8",
      store: {
        available: true,
        trackingKey: "retail-keychron-wireless-keyboard-1",
        fetchedAt: now,
        price: { min: 59.99, max: 59.99, currency: "USD" },
      },
    },
  };
  const store = comparisonItemFromGroup(
    storeGroup,
    { home, budget: "", costs: {} },
    now,
  )!;
  expect(store).toMatchObject({
    id: "store:www.keychron.com:retail-keychron-wireless-keyboard-1",
    kind: "store",
    source: "www.keychron.com",
    price: 59.99,
    deliveredTotal: 79.99,
    shippingState: "quoted",
    shippingLabel: "Seller shipping quoted to TH",
    availability: "in_stock",
    country: "US",
    evidence: null,
  });

  const partsGroup: ProductGroup = {
    kind: "parts",
    id: "parts:1",
    code: "81150-06B60",
    make: "Toyota",
    offers: [
      {
        source: "rrr",
        itemId: "rrr-1",
        title: "Used lamp",
        url: "https://rrr.lt/1",
        imageUrl: null,
        price: 100,
        currency: "EUR",
        condition: "Used",
        seller: "Yard",
        sellerCountry: "SE",
        sellerCountryName: "Sweden",
        fitment: "Toyota Camry 2018",
        partNumber: "81150-06B60",
        warrantyDays: 30,
        availability: "instant",
      },
    ],
  };
  const parts = comparisonItemFromGroup(
    partsGroup,
    { home, budget: "", costs: { "rrr-1@TH": "0" }, code: "81150-06B60" },
    now,
  )!;
  expect(parts).toMatchObject({
    kind: "rrr",
    source: "RRR",
    shippingState: "free",
    availability: "in_stock",
    availabilityLabel: "Ready to ship",
    condition: "Used",
    country: "SE",
    destination: "TH",
    displayCurrency: "USD",
  });
  expect(parts.deliveredTotal).not.toBeNull();
  expect(parts.deliveredLabel).toContain("USD to TH");
  expect(parts.evidence).toContain("Fitment unverified");

  const catalogGroup: ProductGroup = {
    kind: "catalog",
    id: "catalog:p1",
    product: {
      id: "p1",
      name: "Switch",
      modelNumber: "SW1",
      brand: "MikroTik",
      category: "Switch",
      description: "",
    },
    offers: [
      {
        distributorId: "server2u-my",
        productId: "p1",
        modelNumber: "SW1",
        category: "Switch",
        price: 50,
        currency: "USD",
        stockStatus: "in_stock",
        url: "https://server2u.com/1",
        fetchedAt: now,
      },
    ],
  };
  const catalog = comparisonItemFromGroup(
    catalogGroup,
    { home, budget: "", costs: {} },
    now,
  )!;
  expect(catalog).toMatchObject({
    kind: "catalog",
    source: "Server2U",
    deliveredTotal: 53.36,
    shippingState: "estimated",
    availability: "in_stock",
    country: "MY",
    displayCurrency: "USD",
  });
  expect(
    comparisonItemFromGroup(
      {
        kind: "link",
        id: "web:example.com",
        offers: [],
        item: { title: "Web", host: "example.com", url: "https://example.com" },
      },
      { home, budget: "", costs: {} },
    ),
  ).toBeUndefined();
});

it("builds saved product comparison items and marks delivery context", () => {
  const product: Product = {
    id: "switch-1",
    name: "Saved Switch",
    modelNumber: "SW1",
    brand: "MikroTik",
    description: "",
    category: "Switch",
    addedAt: "2026-01-01T00:00:00.000Z",
    isWatched: true,
    listings: [
      {
        distributorId: "server2u-my",
        productId: "switch-1",
        price: 50,
        currency: "USD",
        stockStatus: "in_stock",
        url: "https://server2u.com/1",
        lastChecked: "2026-01-01T00:00:00.000Z",
        priceHistory: [],
      },
    ],
  };
  const item = comparisonItemFromSavedProduct(product, home, "USD", now);
  expect(item).toMatchObject({
    id: "saved:switch-1",
    kind: "saved",
    title: "Saved Switch",
    source: "Server2U",
    price: 50,
    currency: "USD",
    deliveredTotal: 53.36,
    shippingState: "estimated",
    availability: "in_stock",
    condition: null,
    country: "MY",
    destination: "TH",
    displayCurrency: "USD",
  });
  expect(item.deliveredLabel).toContain("to TH");
  const noPrices = comparisonItemFromSavedProduct(
    { ...product, listings: [] },
    home,
    "USD",
    now,
  );
  expect(noPrices).toMatchObject({
    price: null,
    deliveredTotal: null,
    shippingState: "unknown",
    shippingLabel: "Shipping unknown",
    availability: "unknown",
    priceLabel: "No price",
  });
});

function item(id: string): ComparisonItem {
  return {
    id,
    kind: "store",
    title: id,
    subtitle: "",
    source: "store",
    url: null,
    imageUrl: null,
    price: 10,
    currency: "USD",
    priceLabel: "$10.00 USD",
    deliveredTotal: 10,
    deliveredLabel: "Est. $10.00 USD to TH",
    shippingState: "free",
    shippingLabel: "Free seller shipping to TH",
    availability: "in_stock",
    availabilityLabel: "Available",
    condition: null,
    country: "US",
    evidence: null,
    destination: "TH",
    displayCurrency: "USD",
    addedAt: 1,
  };
}

it("deduplicates, caps at four and parses saved comparison items safely", () => {
  const items = ["a", "b", "c", "d", "e"].reduce(
    (list, id) => addComparisonItem(list, item(id)),
    [] as ComparisonItem[],
  );
  expect(items.map((row) => row.id)).toEqual(["a", "b", "c", "d"]);
  expect(
    addComparisonItem(items, { ...item("d"), price: 12 }).find(
      (row) => row.id === "d",
    )?.price,
  ).toBe(12);
  expect(removeComparisonItem(items, "b").map((row) => row.id)).toEqual([
    "a",
    "c",
    "d",
  ]);
  expect(
    parseComparisonItems(
      JSON.stringify([
        item("a"),
        item("a"),
        { ...item("b"), kind: "bad", title: "" },
        null,
      ]),
    ),
  ).toEqual([item("a")]);
  expect(parseComparisonItems("bad")).toEqual([]);
});

it("persists comparison items and clears them with account data", async () => {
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
  expect(await db.addComparisonItem(item("a"))).toHaveLength(1);
  expect(await db.addComparisonItem(item("b"))).toHaveLength(2);
  expect((await db.removeComparisonItem("a")).map((row) => row.id)).toEqual(["b"]);
  expect(await db.clearComparisonItems()).toEqual([]);
  await db.addComparisonItem(item("c"));
  await db.clearAccountData();
  expect(await db.getComparisonItems()).toEqual([]);
  expect(map.has(COMPARISON_ITEMS_KEY)).toBe(false);
});
