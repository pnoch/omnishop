import { expect, it } from "vitest";
import {
  compareSearchOffers,
  formatWeightKg,
  savedRetailLabel,
  storeSummary,
  storeVariantWeightKg,
} from "../lib/search-offers";
import type { SearchOffer } from "../shared/web-discovery";
import type { Product } from "../lib/types";
import { ebayOfferSummary } from "../lib/group-summary";
import type { EbaySearchListing } from "../shared/ebay-search";

function savedRetailProduct(variant = true): Product {
  const parent = "retail-keychron-wireless-keyboard-1";
  const id = variant ? `${parent}-v555000111222333` : parent;
  return {
    id,
    name: variant ? "Wireless Keyboard – Black" : "Wireless Keyboard",
    modelNumber: id,
    brand: "www.keychron.com",
    description: "",
    category: "wireless keyboard",
    addedAt: "2026-01-01T00:00:00.000Z",
    isWatched: true,
    ...(variant
      ? { retailVariant: { id: "555000111222333", title: "Black" } }
      : {}),
    listings: [
      {
        distributorId: "retail-keychron",
        productId: id,
        price: 59.99,
        currency: "USD",
        stockStatus: variant ? "in_stock" : "unknown",
        url: "https://www.keychron.com/products/keychron-k8",
        lastChecked: "2026-01-01T00:00:00.000Z",
        priceHistory: [],
      },
    ],
  };
}

function savedSettings(productId: string) {
  return {
    shipToCountry: "TH",
    displayCurrency: "USD",
    parcelEstimates: {
      [JSON.stringify(["TH", "USD", productId])]: {
        weight: "",
        quotes: {},
        sellerQuotes: { "retail-keychron:TH": "20" },
      },
    },
  };
}

it("shows a saved exact variant delivered total when a shipping quote exists", () => {
  const product = savedRetailProduct();
  expect(savedRetailLabel(product, savedSettings(product.id), "USD")).toBe(
    "Exact variant · Est. $79.99 delivered to TH",
  );
  const imported = savedRetailLabel(
    product,
    {
      ...savedSettings(product.id),
      includeImportEstimate: true,
    },
    "USD",
  );
  expect(imported).toMatch(/^Exact variant · Est\. \$/);
  expect(imported).toContain("delivered to TH");
  expect(imported).not.toContain("Shipping unknown");
  expect(savedRetailLabel(product, undefined, "USD")).toBe(
    "Exact variant · Shipping unknown",
  );
  const parent = savedRetailProduct(false);
  expect(savedRetailLabel(parent, savedSettings(parent.id), "USD")).toBe(
    "Starting price · Shipping unknown",
  );
});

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
  expect(quoted.shippingState).toBe("quoted");
  expect(quoted.shippingLabel).toBe("Seller shipping quoted to TH");
  const unknown = storeSummary(store, "", false, undefined);
  expect(unknown.detail).toBe("Listed as available · Shipping unknown");
  expect(unknown.shippingState).toBe("unknown");
  expect(unknown.shippingLabel).toBe("Shipping unknown");
  const free = storeSummary(store, "", false, {
    ...home,
    parcelEstimates: {
      '["TH","USD","retail-keychron-wireless-keyboard-1"]': {
        weight: "",
        quotes: {},
        sellerQuotes: { "retail-keychron:TH": "0" },
      },
    },
  });
  expect(free.shippingState).toBe("free");
  expect(free.shippingLabel).toBe("Free seller shipping to TH");
  const range = storeSummary(
    { ...store, usd: { min: 10, max: 20 } },
    "",
    false,
    home,
  );
  expect(range.detail).toContain("Shipping unknown");
});
it("shows eBay item price, seller shipping and delivered total separately", () => {
  const item: EbaySearchListing = {
    itemId: "1",
    title: "Camera",
    url: "https://www.ebay.com/itm/1",
    imageUrl: null,
    price: 100,
    currency: "USD",
    condition: "Used",
    seller: "yard",
    shipping: "20 USD",
    shippingQuote: {
      cost: 20,
      currency: "USD",
      type: "fixed",
      destination: "TH",
    },
  };
  const summary = ebayOfferSummary(
    item,
    { displayCurrency: "USD", shipToCountry: "TH" },
    "under USD 130",
  );
  expect(summary.item).toContain("$100.00");
  expect(summary.shipping).toBe("Shipping $20.00 USD · estimate to TH");
  expect(summary.delivered).toBe(
    "Est. item + shipping $120.00 USD to TH · before import charges",
  );
  expect(summary.budgetStatus).toBe("Within budget");
  expect(summary.total).toBe(120);
  expect(
    ebayOfferSummary(
      { ...item, shippingQuote: undefined, shipping: null },
      { displayCurrency: "USD", shipToCountry: "TH" },
      "under USD 130",
    ),
  ).toMatchObject({
    shipping: "Shipping unknown",
    delivered: "",
    budgetStatus: "Budget unconfirmed",
    total: null,
  });
  const mismatch = ebayOfferSummary(
    {
      ...item,
      shipping: "Free shipping",
      shippingQuote: {
        cost: 0,
        currency: "USD",
        type: "fixed",
        destination: "US",
      },
    },
    { displayCurrency: "USD", shipToCountry: "TH" },
  );
  expect(mismatch.shipping).toBe(
    "Free shipping · estimate for US, confirm to TH",
  );
  expect(mismatch.delivered).toBe("");
  const free = ebayOfferSummary(
    {
      ...item,
      shipping: "Free shipping",
      shippingQuote: {
        cost: 0,
        currency: "USD",
        type: "fixed",
        destination: "TH",
      },
    },
    { displayCurrency: "USD", shipToCountry: "TH" },
  );
  expect(free.shipping).toBe("Free shipping · estimate to TH");
  expect(free.delivered).toContain("$100.00 USD to TH");
});

it("uses seller weight only when the variant weight is unambiguous", () => {
  const options = {
    fetchedAt: 1,
    variants: [
      { id: "1", title: "Black", price: 10, available: true, weightKg: 0.454 },
      { id: "2", title: "White", price: 12, available: true, weightKg: 0.458 },
    ],
  };
  expect(storeVariantWeightKg(options)).toBeUndefined();
  expect(storeVariantWeightKg(options, "2")).toBe(0.458);
  expect(
    storeVariantWeightKg({
      fetchedAt: 1,
      variants: [
        { id: "1", title: "Only", price: 10, available: true, weightKg: 0.8 },
        { id: "2", title: "Same", price: 12, available: true, weightKg: 0.8 },
      ],
    }),
  ).toBe(0.8);
  expect(storeVariantWeightKg({ fetchedAt: 1, variants: [] })).toBeUndefined();
  expect(formatWeightKg(0.454)).toBe("0.454");
  expect(formatWeightKg(1.2309)).toBe("1.231");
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

it("shows native-currency storefront prices and converts budgets", () => {
  const store = {
    available: true,
    price: { min: 59.99, max: 59.99, currency: "GBP" },
    fetchedAt: Date.now(),
    trackingKey: "retail-keychron-uk-wireless-keyboard-4669741170777",
  };
  const over = storeSummary(store, "under USD 70");
  expect(over.price).toBe("£59.99 GBP");
  expect(over.detail).toContain("Over budget");
  expect(storeSummary(store, "under USD 80").detail).toContain(
    "Within budget before shipping",
  );
  expect(
    storeSummary(
      { available: true, price: { min: 40, max: 60, currency: "EUR" } },
      "under USD 70",
    ).price,
  ).toBe("€40.00 – €60.00 EUR");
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
