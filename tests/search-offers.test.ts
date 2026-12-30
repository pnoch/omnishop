import { expect, it } from "vitest";
import { compareSearchOffers, storeSummary } from "../lib/search-offers";
import type { SearchOffer } from "../shared/web-discovery";

it("compares a retail price range without promising delivered costs", () => {
  const store = { available: true, usd: { min: 10, max: 20 } };
  expect(storeSummary(store, "under USD 10").detail).toContain("Over budget");
  expect(storeSummary(store, "under USD 15").detail).toContain(
    "Budget unconfirmed",
  );
  expect(storeSummary(store, "under USD 25").detail).toContain(
    "Within budget before shipping",
  );
  expect(storeSummary(store, "under USD 25", true).detail).toContain(
    "Budget unconfirmed",
  );
});

it("puts estimated routes ahead of cheaper items without shipping and shows the destination", () => {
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
  const items = [
    { ...offer, distributorId: "apple-us", price: 1, currency: "USD" },
    offer,
  ];
  const rows = compareSearchOffers(items, {
    shipToCountry: "TH",
    displayCurrency: "EUR",
  });
  expect(rows[0].detail).toContain("TH");
  expect(rows[0].detail).toContain("144.00");
  expect(rows[1].detail).toContain("No delivery estimate");
  expect(rows[1].detail).toContain("US only");
  expect(rows[0].detail).toContain("Shipping €44.00");
  const free = compareSearchOffers([offer], {
    shipToCountry: "TH",
    displayCurrency: "EUR",
    parcelEstimates: {
      '["TH","EUR","switch"]': {
        weight: "",
        quotes: {},
        sellerQuotes: { "getic-gr:TH": "0" },
      },
    },
  });
  expect(free[0].detail).toContain("Free shipping");
  expect(
    compareSearchOffers(items, { displayCurrency: "EUR" })[0].title,
  ).toContain("Apple");
});
