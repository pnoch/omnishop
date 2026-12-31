import { expect, it } from "vitest";
import { compareSearchOffers, storeSummary } from "../lib/search-offers";
import type { SearchOffer } from "../shared/web-discovery";

it("shows a saved seller shipping quote on a retail search card", () => {
  const productId = "retail-keychron-wireless-keyboard-1";
  const store = {
    available: true,
    usd: { min: 59.99, max: 59.99 },
    fetchedAt: Date.now(),
    trackingKey: productId,
  };
  const home = {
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
  const quoted = storeSummary(store, "", false, home);
  expect(quoted.detail).toContain("Est.");
  expect(quoted.detail).toContain("79.99");
  expect(quoted.detail).toContain("to TH");
  expect(quoted.detail).toContain("Shipping");
  expect(storeSummary(store, "", false, undefined).detail).toBe(
    "Listed as available · Shipping unknown",
  );
  const range = storeSummary(
    { ...store, usd: { min: 10, max: 20 } },
    "",
    false,
    home,
  );
  expect(range.detail).toContain("Shipping unknown");
});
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
  expect(storeSummary(store, "between USD 20 and USD 25").detail).toContain(
    "Budget unconfirmed",
  );
  expect(
    storeSummary(
      { available: true, usd: { min: 22, max: 24 } },
      "between USD 20 and USD 25",
    ).detail,
  ).toContain("Within budget before shipping");
  expect(
    storeSummary(
      { available: true, usd: { min: 10, max: 12 } },
      "between USD 20 and USD 25",
    ).detail,
  ).toContain("Below budget range");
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
  const imported = compareSearchOffers([offer], {
    shipToCountry: "TH",
    displayCurrency: "EUR",
    includeImportEstimate: true,
    parcelEstimates: {
      '["TH","EUR","switch"]': {
        weight: "",
        quotes: {},
        sellerQuotes: { "getic-gr:TH": "0" },
      },
    },
  });
  expect(imported[0].detail).toContain("Tax/duty");
  expect(imported[0].detail).toContain("import estimate");
  const forwarded = compareSearchOffers([offer], {
    shipToCountry: "TH",
    displayCurrency: "EUR",
    forwardersByDestination: {
      TH: [{ country: "SG", currency: "EUR", flat: 35 }],
    },
    parcelEstimates: {
      '["TH","EUR","switch"]': {
        weight: "",
        quotes: {},
        sellerQuotes: { "getic-gr:SG": "5" },
      },
    },
  });
  expect(forwarded[0].total).toBe(140);
  expect(forwarded[0].detail).toContain("to TH via SG");
  expect(forwarded[0].detail).toContain("Shipping €5.00");
  expect(forwarded[0].detail).toContain("Forwarding €35.00");
  expect(
    compareSearchOffers(items, { displayCurrency: "EUR" })[0].title,
  ).toContain("Apple");
});
