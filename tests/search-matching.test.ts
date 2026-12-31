import { expect, it } from "vitest";
import { searchCatalog } from "@shared/catalog";
import {
  matchingStoreLinks,
  storeCategory,
} from "../shared/store-search";
import {
  mergeFollowUp,
  shoppingQuery,
} from "../shared/src/shopping-query";
import { budgetLabel } from "../lib/search-offers";

it("normalizes capacities, speeds, refresh rates and screen sizes", () => {
  expect(searchCatalog("32GB graphics card").map((p) => p.modelNumber)).toEqual([
    "RTX 5090",
  ]);
  expect(searchCatalog("32 GB GPU").map((p) => p.modelNumber)).toEqual([
    "RTX 5090",
  ]);
  expect(searchCatalog("1TB handheld gaming").map((p) => p.modelNumber)).toContain(
    "SD-OLED-1TB",
  );
  for (const query of ["16in laptop", "16 inch laptop", "16-inch laptop"])
    expect(searchCatalog(query).map((p) => p.modelNumber)).toContain("M4 Max");
  expect(searchCatalog("Samsung 990 Pro 4TB").map((p) => p.modelNumber)).toEqual([
    "MZ-V9P4T0BW",
  ]);
  expect(searchCatalog("Samsung 990 Pro 2TB")).toEqual([]);
  expect(searchCatalog("2.4GHz wifi router").map((p) => p.modelNumber)).toContain(
    "L41G-2axD",
  );
});

it("matches common shopping synonyms and ranks model and category matches first", () => {
  expect(searchCatalog("ANC headphones").map((p) => p.id)).toContain(
    "sony-wh-1000xm6",
  );
  expect(searchCatalog("quiet headphones").map((p) => p.id)).toContain(
    "sony-wh-1000xm6",
  );
  expect(searchCatalog("quiet fan").map((p) => p.id)).toContain(
    "noctua-nf-a12x25",
  );
  expect(searchCatalog("blocks noise headphones").map((p) => p.id)).toContain(
    "sony-wh-1000xm6",
  );
  expect(
    searchCatalog("noise cancelling headphones").map((p) => p.id),
  ).toContain("sony-wh-1000xm6");
  expect(
    searchCatalog("2.5GbE router").some(
      (p) => p.modelNumber === "C53UiG+5HPaxD2HPaxD",
    ),
  ).toBe(true);
  expect(
    searchCatalog("2.5GbE router").some((p) => p.modelNumber === "U6+"),
  ).toBe(false);
  expect(
    searchCatalog("10GbE network card").some((p) => p.id === "intel-x550-t2"),
  ).toBe(true);
  expect(searchCatalog("mikrotik router")[0]?.category).toBe("Router");
  expect(
    searchCatalog("active cooler for raspberry pi 5")[0]?.id,
  ).toBe("raspberry-pi-active-cooler");
  expect(
    searchCatalog(
      "wireless noise cancelling headphones with good battery",
    ).map((p) => p.id),
  ).toContain("sony-wh-1000xm6");
  expect(searchCatalog("wireless headphones").map((p) => p.id)).toContain(
    "sony-wh-1000xm6",
  );
});

const storeRows = [
  {
    title: "Keychron K8 Tenkeyless Wireless Mechanical Keyboard",
    host: "www.keychron.com",
    url: "https://www.keychron.com/products/k8",
    store: {
      trackingKey: "retail-keychron-wireless-keyboard-1",
      available: true,
      usd: { min: 59.99, max: 59.99 },
    },
  },
  {
    title: "Wireless Earbuds",
    host: "www.jlab.com",
    url: "https://www.jlab.com/products/earbuds",
    store: {
      trackingKey: "retail-jlab-earbuds-2",
      available: true,
      usd: { min: 29.99, max: 29.99 },
    },
  },
  {
    title: "Powerbank 10000mAh",
    host: "www.baseus.com",
    url: "https://www.baseus.com/products/powerbank",
    store: {
      trackingKey: "retail-baseus-power-bank-3",
      available: true,
      usd: { min: 39.99, max: 39.99 },
    },
  },
  {
    title: "USB-C Cable 100W",
    host: "www.baseus.com",
    url: "https://www.baseus.com/products/cable",
    store: {
      trackingKey: "retail-baseus-usb-c-cable-4",
      available: true,
      usd: { min: 9.99, max: 9.99 },
    },
  },
];

it("adds spelling tolerance and unit normalization to direct store matching", () => {
  expect(matchingStoreLinks(storeRows, "mechanical keybords")).toHaveLength(1);
  expect(
    matchingStoreLinks(storeRows, "keychron keybord")[0]?.title,
  ).toContain("Keychron");
  expect(matchingStoreLinks(storeRows, "keychron keyboards")).toHaveLength(1);
  expect(matchingStoreLinks(storeRows, "wireless earphones")[0]?.title).toBe(
    "Wireless Earbuds",
  );
  expect(matchingStoreLinks(storeRows, "power bank")[0]?.title).toBe(
    "Powerbank 10000mAh",
  );
  expect(matchingStoreLinks(storeRows, "100 W USB-C cable")).toHaveLength(1);
  expect(matchingStoreLinks(storeRows, "10W USB-C cable")).toHaveLength(0);
  expect(storeCategory("wireless keybords")).toBe("wireless keyboard");
});

it("merges constraint-only follow-ups into the previous search", () => {
  expect(mergeFollowUp("wireless headphones", "under $150")).toBe(
    "wireless headphones under $150",
  );
  expect(
    mergeFollowUp("wireless headphones under $150", "in stock only"),
  ).toBe("wireless headphones under $150 in stock only");
  expect(
    mergeFollowUp(
      "wireless headphones under $200 delivered to Thailand",
      "under $150",
    ),
  ).toBe("wireless headphones under $150 delivered to Thailand");
  expect(mergeFollowUp("wireless headphones", "delivered via Singapore")).toBe(
    "wireless headphones delivered via Singapore",
  );
  expect(mergeFollowUp("wireless headphones", "cheapest")).toBe(
    "wireless headphones cheapest",
  );
  expect(
    mergeFollowUp("2017 Volvo XC90 ERAD, used, delivered to Thailand", "used only"),
  ).toBe("2017 Volvo XC90 ERAD used only delivered to Thailand");
  expect(mergeFollowUp("2017 Volvo XC90 ERAD", "refurbished")).toBe(
    "2017 Volvo XC90 ERAD refurbished",
  );
  expect(mergeFollowUp("wireless headphones", "gaming headphones")).toBeNull();
  expect(mergeFollowUp("", "under $150")).toBeNull();
});
it("accepts explicit budgets in every supported currency and keeps ambiguous symbols unconfirmed", () => {
  expect(shoppingQuery("robot vacuum under AUD 500")).toMatchObject({
    terms: "robot vacuum",
    budget: "under AUD 500",
  });
  expect(shoppingQuery("robot vacuum under 500 aud")).toMatchObject({
    terms: "robot vacuum",
    budget: "under 500 aud",
  });
  expect(shoppingQuery("camera under ¥50000")).toMatchObject({
    terms: "camera",
    budget: "under ¥50000",
  });
  expect(budgetLabel("under AUD 500", 100, "AUD")).toBe("Within budget");
  expect(budgetLabel("under CAD 100", 100, "CAD")).toBe("Over budget");
  expect(budgetLabel("up to 100 CAD", 100, "CAD")).toBe("Within budget");
  expect(budgetLabel("under JPY 50000", 100, "USD")).toBe("Within budget");
  expect(budgetLabel("under 100 USD", 50, "EUR")).toBe("Within budget");
  expect(budgetLabel("under ₹50000", 100, "INR")).toBe("Within budget");
  expect(budgetLabel("under ¥50000", 1, "JPY")).toBe("Budget unconfirmed");
  expect(budgetLabel("under $100", 1, "USD")).toBe("Budget unconfirmed");
});

it("parses budget ranges without hiding below-range or over-budget items", () => {
  for (const [query, budget] of [
    ["headphones between AUD 100 and AUD 200", "between AUD 100 and AUD 200"],
    ["headphones from $100 to $200", "from $100 to $200"],
    ["headphones 100-200 USD", "100-200 USD"],
  ] as const)
    expect(shoppingQuery(query)).toMatchObject({
      terms: "headphones",
      budget,
    });
  expect(budgetLabel("between AUD 100 and AUD 200", 150, "AUD")).toBe(
    "Within budget",
  );
  expect(budgetLabel("between AUD 100 and AUD 200", 50, "AUD")).toBe(
    "Below budget range",
  );
  expect(budgetLabel("between AUD 100 and AUD 200", 250, "AUD")).toBe(
    "Over budget",
  );
  expect(budgetLabel("between $100 and $200", 150, "USD")).toBe(
    "Budget unconfirmed",
  );
  expect(budgetLabel("from 100 to 120 EUR", 150, "USD")).toBe("Over budget");
  expect(shoppingQuery("$100-$200")).toMatchObject({
    terms: "",
    budget: "$100-$200",
  });
  expect(budgetLabel("$100-$200", 150, "USD")).toBe("Budget unconfirmed");
});

it("does not treat product version or model ranges as budgets", () => {
  expect(shoppingQuery("USB 3.0-4 port hub")).toMatchObject({
    terms: "USB 3.0-4 port hub",
    budget: "",
  });
  expect(shoppingQuery("RTX 4090-5090")).toMatchObject({
    terms: "RTX 4090-5090",
    budget: "",
  });
  expect(shoppingQuery("headphones 100-200")).toMatchObject({
    terms: "headphones 100-200",
    budget: "",
  });
  expect(shoppingQuery("Volvo XC90 from 2017 to 2020")).toMatchObject({
    terms: "Volvo XC90 from 2017 to 2020",
    budget: "",
  });
});
