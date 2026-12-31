import { it, expect } from "vitest";
import { searchCatalog } from "@shared/catalog";
import { searchTerms } from "../lib/grouped-search";
import { comparisonSettings, compareSearchOffers } from "../lib/search-offers";
import type { SearchOffer } from "../shared/web-discovery";
import { PRICE_SNAPSHOT_TTL_MS } from "../shared/const";
it.each([
  [
    "MikroTik CRS326 Under ฿20000 delivered via Singapore",
    "MikroTik CRS326",
    4,
  ],
  ["CRS326-24S+2Q+RM Cheapest in stock", "CRS326-24S+2Q+RM", 1],
  ["CRS326 Sort by lowest delivered cost", "CRS326", 4],
] as const)("preserves model for %s", (query, terms, count) => {
  expect(searchTerms(query)).toMatchObject({ terms, priceSensitive: true });
  expect(searchCatalog(query)).toHaveLength(count);
});
const offer: SearchOffer = {
  productId: "switch",
  category: "Networking Switch",
  modelNumber: "switch",
  distributorId: "getic-gr",
  price: 100,
  currency: "EUR",
  fetchedAt: Date.now(),
  stockStatus: "in_stock",
  url: "https://getic.com/p",
};
const settings = {
  shipToCountry: "TH",
  displayCurrency: "EUR",
  forwardersByDestination: {
    TH: [{ country: "SG", currency: "EUR", flat: 35 }],
  },
  parcelEstimates: {
    '["TH","EUR","switch"]': {
      weight: "",
      quotes: {},
      sellerQuotes: { "getic-gr:TH": "0", "getic-gr:SG": "5" },
    },
  },
};
it.each([
  ["wireless headphones, cheapest first", "wireless headphones"],
  ["wireless headphones only show cheaper ones", "wireless headphones"],
  ["wireless headphones sort by price", "wireless headphones"],
  ["wireless headphones lowest price", "wireless headphones"],
])("turns price follow-ups into a price sort for %s", (query, terms) => {
  expect(searchTerms(query)).toMatchObject({
    terms,
    priceSensitive: true,
    deliveredSort: false,
  });
});
it("keeps sort detection when constraints are reordered", () => {
  expect(
    searchTerms("wireless headphones cheapest in stock delivered to Thailand"),
  ).toMatchObject({
    terms: "wireless headphones",
    priceSensitive: true,
    deliveredSort: false,
  });
  expect(
    searchTerms(
      "wireless headphones delivered via Singapore sort by lowest delivered cost",
    ),
  ).toMatchObject({
    terms: "wireless headphones",
    priceSensitive: true,
    deliveredSort: true,
  });
  expect(searchTerms("wireless headphones best price")).toMatchObject({
    terms: "wireless headphones",
    priceSensitive: true,
  });
});
it("uses only a complete Singapore route to the saved destination, even with free direct shipping", () => {
  const request = searchTerms(
    "MikroTik CRS326 Under ฿20000 delivered via Singapore",
  );
  expect(request.budget).toBe("Under ฿20000");
  const home = comparisonSettings(settings, request.delivery);
  expect(home.shipToCountry).toBe("TH");
  expect(compareSearchOffers([offer], home)[0]).toMatchObject({
    total: 140,
    detail: expect.stringContaining("to TH via SG"),
  });
  for (const delivery of [
    "delivered via Japan",
    "delivered via Atlantis",
    "delivered to USA via Singapore",
  ])
    expect(
      compareSearchOffers([offer], comparisonSettings(settings, delivery))[0]
        .total,
    ).toBe(Infinity);
});
it("rejects stale, future or unknown-stock rows before comparing", () => {
  const invalid = JSON.parse(
    JSON.stringify({ ...offer, stockStatus: "unknown", price: 1 }),
  );
  expect(
    compareSearchOffers(
      [
        invalid,
        { ...offer, fetchedAt: Date.now() - PRICE_SNAPSHOT_TTL_MS },
        { ...offer, fetchedAt: Date.now() + 100000 },
        offer,
      ],
      settings,
    ),
  ).toHaveLength(1);
});
