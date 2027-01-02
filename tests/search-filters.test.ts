import { expect, it } from "vitest";
import {
  activeSearchFilterCount,
  emptySearchFilters,
  filterSearchGroups,
  priceFilterStatus,
  searchFilterOptions,
} from "../lib/search-filters";
import type { ProductGroup } from "../lib/grouped-search";
import type { ComparisonSettings } from "../lib/search-offers";
import { rrrCostKey } from "../shared/rrr-search";

const now = Date.now();
const ebay = (
  id: string,
  price: number,
  options: {
    condition?: string;
    country?: string;
    market?: "US" | "GB";
    quote?: { cost: number; destination: string };
  } = {},
): ProductGroup => ({
  kind: "ebay",
  id: `ebay:${id}`,
  offers: [],
  item: {
    itemId: id,
    title: id,
    url: `https://www.ebay.com/itm/${id}`,
    imageUrl: null,
    price,
    currency: "USD",
    condition: options.condition ?? "Used",
    seller: "seller",
    shipping: options.quote ? "free" : null,
    market: options.market ?? "US",
    ...(options.country ? { country: options.country } : {}),
    ...(options.quote
      ? {
          shippingQuote: {
            cost: options.quote.cost,
            currency: "USD",
            type: "fixed" as const,
            destination: options.quote.destination,
          },
        }
      : {}),
  },
});

const groups: ProductGroup[] = [
  ebay("ebay-us-free", 100, {
    country: "US",
    quote: { cost: 0, destination: "TH" },
  }),
  ebay("ebay-gb-refurb", 50, {
    condition: "Seller refurbished",
    country: "GB",
    market: "GB",
  }),
  ebay("ebay-us-mismatch", 80, {
    country: "US",
    quote: { cost: 0, destination: "US" },
  }),
  ebay("ebay-new", 150, {
    condition: "New",
    country: "US",
  }),
  {
    kind: "parts",
    id: "parts:oem",
    code: "12345",
    make: "Volvo",
    offers: [
      {
        source: "rrr",
        itemId: "p-se",
        title: "SE part",
        url: "https://rrr.lt/1",
        imageUrl: null,
        price: 100,
        currency: "EUR",
        condition: "Used",
        seller: "SE yard",
        sellerCountry: "SE",
        sellerCountryName: "Sweden",
        fitment: null,
        partNumber: "12345",
        warrantyDays: 30,
        availability: "instant",
      },
      {
        source: "rrr",
        itemId: "p-pl",
        title: "PL part",
        url: "https://rrr.lt/2",
        imageUrl: null,
        price: 200,
        currency: "EUR",
        condition: "Used",
        seller: "PL yard",
        sellerCountry: "PL",
        sellerCountryName: "Poland",
        fitment: null,
        partNumber: "12345",
        warrantyDays: 30,
        availability: "instant",
      },
      {
        source: "rrr",
        itemId: "p-check",
        title: "Check part",
        url: "https://rrr.lt/3",
        imageUrl: null,
        price: 30,
        currency: "EUR",
        condition: "Used",
        seller: "SE yard",
        sellerCountry: "SE",
        sellerCountryName: "Sweden",
        fitment: null,
        partNumber: "12345",
        warrantyDays: 30,
        availability: "check",
      },
    ],
  },
  {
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
  },
  {
    kind: "link",
    id: "store:levoit.ca",
    offers: [],
    item: {
      title: "Air Purifier",
      host: "levoit.ca",
      url: "https://levoit.ca/products/p",
      store: {
        available: true,
        trackingKey: "retail-levoit-ca-air-purifier-9614341177495",
        fetchedAt: now,
        price: { min: 100, max: 100, currency: "CAD" },
      },
    },
  },
  {
    kind: "link",
    id: "web:example.com",
    offers: [],
    item: {
      title: "Web thing",
      host: "example.com",
      url: "https://example.com/p",
      listed: { price: 20, currency: "USD" },
    },
  },
];

function context(
  costs: Record<string, string> = {},
  parcelEstimates: ComparisonSettings["parcelEstimates"] = {},
): { home: ComparisonSettings; costs: Record<string, string> } {
  return {
    home: {
      shipToCountry: "TH",
      displayCurrency: "USD",
      parcelEstimates,
    },
    costs,
  };
}

it("derives source, country and condition options from the available groups", () => {
  const options = searchFilterOptions(groups);
  expect(options.sources.map((o) => o.label)).toEqual([
    "Catalog",
    "eBay GB",
    "eBay US",
    "example.com (web)",
    "levoit.ca",
    "RRR",
  ]);
  expect(options.countries).toEqual(
    expect.arrayContaining([
      { value: "US", label: "United States" },
      { value: "GB", label: "United Kingdom" },
      { value: "SE", label: "Sweden" },
      { value: "PL", label: "Poland" },
      { value: "MY", label: "Malaysia" },
      { value: "CA", label: "Canada" },
    ]),
  );
  expect(options.conditions).toEqual([
    { value: "new", label: "New" },
    { value: "used", label: "Used" },
    { value: "refurbished", label: "Refurbished" },
  ]);
});

it("counts active criteria and validates price bounds", () => {
  expect(activeSearchFilterCount(emptySearchFilters())).toBe(0);
  expect(
    activeSearchFilterCount({
      ...emptySearchFilters(),
      minPrice: "10",
      maxPrice: "50",
      availableOnly: true,
      condition: "used",
      country: "TH",
      source: "ebay:US",
      shipping: "free",
    }),
  ).toBe(6);
  expect(priceFilterStatus({ ...emptySearchFilters(), minPrice: "abc" }).error).toContain(
    "up to two decimals",
  );
  expect(
    priceFilterStatus({
      ...emptySearchFilters(),
      minPrice: "50",
      maxPrice: "10",
    }).error,
  ).toBe("Minimum price is above maximum price.");
  expect(
    priceFilterStatus({ ...emptySearchFilters(), minPrice: "10,5" }),
  ).toMatchObject({ min: 10.5, error: "" });
});

it("filters eBay, RRR, catalog and storefront groups consistently", () => {
  const ctx = context({
    [rrrCostKey("p-se", "TH")]: "0",
    [rrrCostKey("p-pl", "TH")]: "15",
  });
  const source = filterSearchGroups(
    groups,
    { ...emptySearchFilters(), source: "ebay:US" },
    ctx,
  );
  expect(source.map((g) => g.id)).toEqual([
    "ebay:ebay-us-free",
    "ebay:ebay-us-mismatch",
    "ebay:ebay-new",
  ]);
  const maxPrice = filterSearchGroups(
    groups,
    { ...emptySearchFilters(), source: "ebay:US", maxPrice: "90" },
    ctx,
  );
  expect(maxPrice.map((g) => g.id)).toEqual(["ebay:ebay-us-mismatch"]);
  const newOnly = filterSearchGroups(
    groups,
    { ...emptySearchFilters(), condition: "new" },
    ctx,
  );
  expect(newOnly.map((g) => g.id)).toEqual(["ebay:ebay-new"]);
  const used = filterSearchGroups(
    groups,
    { ...emptySearchFilters(), condition: "used" },
    ctx,
  );
  expect(used.map((g) => g.id)).toEqual([
    "ebay:ebay-us-free",
    "ebay:ebay-us-mismatch",
    "parts:oem",
  ]);
  const sweden = filterSearchGroups(
    groups,
    { ...emptySearchFilters(), country: "SE", availableOnly: true },
    ctx,
  );
  expect(sweden).toHaveLength(1);
  expect(sweden[0]?.kind).toBe("parts");
  if (sweden[0]?.kind === "parts")
    expect(sweden[0].offers.map((o) => o.itemId)).toEqual(["p-se"]);
  const free = filterSearchGroups(
    groups,
    { ...emptySearchFilters(), shipping: "free" },
    ctx,
  );
  expect(free.map((g) => g.id)).toEqual(["ebay:ebay-us-free", "parts:oem"]);
  const known = filterSearchGroups(
    groups,
    { ...emptySearchFilters(), shipping: "known" },
    ctx,
  );
  expect(known.map((g) => g.id)).toContain("ebay:ebay-us-free");
  expect(known.map((g) => g.id)).toContain("catalog:p1");
  expect(known.map((g) => g.id)).not.toContain("ebay:ebay-us-mismatch");
  const available = filterSearchGroups(
    groups,
    { ...emptySearchFilters(), availableOnly: true },
    ctx,
  );
  expect(available.map((g) => g.id)).not.toContain("web:example.com");
  expect(available.map((g) => g.id)).toContain("store:levoit.ca");
  const storeCountry = filterSearchGroups(
    groups,
    { ...emptySearchFilters(), country: "CA" },
    ctx,
  );
  expect(storeCountry.map((g) => g.id)).toEqual(["store:levoit.ca"]);
});

it("keeps direct-store shipping tied to the destination and saved quote", () => {
  const productId = "retail-levoit-ca-air-purifier-9614341177495";
  const parcelKey = JSON.stringify(["TH", "USD", productId]);
  const quoted = filterSearchGroups(
    groups,
    { ...emptySearchFilters(), shipping: "free" },
    context({}, {
      [parcelKey]: {
        weight: "",
        quotes: {},
        sellerQuotes: { "retail-levoit-ca:TH": "0" },
      },
    }),
  );
  expect(quoted.map((g) => g.id)).toContain("store:levoit.ca");
  const noQuote = filterSearchGroups(
    groups,
    { ...emptySearchFilters(), shipping: "known" },
    context(),
  );
  expect(noQuote.map((g) => g.id)).not.toContain("store:levoit.ca");
});
