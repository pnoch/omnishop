import { expect, it } from "vitest";
import { groupSummary } from "../lib/group-summary";
it("orders item-only offers in display currency with missing FX last", () => {
  const [group] = groupResults({
    rrr: [
      { ...part("a", "01"), currency: "XXX", price: 1 },
      { ...part("b", "01"), currency: "EUR", price: 5 },
      { ...part("c", "01"), currency: "THB", price: 10 },
    ],
  });
  if (group.kind !== "parts") throw Error(group.kind);
  expect(
    groupSummary(group, {
      home: { displayCurrency: "USD" },
      budget: "",
      costs: {},
    }).summary,
  ).toContain("THB");
});
import { groupResults, searchTerms } from "../lib/grouped-search";
import { budgetLabel, comparisonSettings } from "../lib/search-offers";
import type { RrrSearchListing } from "../shared/rrr-search";

function part(
  itemId: string,
  manufacturerNumber: string,
  make?: string,
): RrrSearchListing & { make?: string } {
  return {
    itemId,
    make,
    manufacturerNumber,
    visibleNumbers: ["00123"],
    partNumber: "00123",
    source: "rrr",
    availability: "instant",
    url: `https://rrr.lt/${itemId}`,
    title: "Volvo motor",
    price: 10,
    currency: "EUR",
    condition: "Used",
    imageUrl: null,
    seller: null,
    sellerCountry: null,
    sellerCountryName: null,
    fitment: null,
    warrantyDays: null,
  };
}
it("keeps unknown make, visible markings, leading zeroes and suffixes distinct", () => {
  const rrr = [
    part("a", "00123"),
    part("b", " 00123 "),
    part("c", "00123", "Volvo"),
    part("d", "123"),
    part("e", "00123-A"),
    part("f", ""),
    part("g", ""),
    part("a", "00123"),
  ];
  expect(groupResults({ rrr }).map((g) => g.offers.length)).toEqual([
    2, 1, 1, 1, 1, 1,
  ]);
});
it("keeps vehicle details separate from condition and delivery", () => {
  expect(
    searchTerms("2017 Volvo XC90 ERAD, used, delivered to Thailand").terms,
  ).toBe("2017 Volvo XC90 ERAD");
});
it("compares only explicit budgets and compatible destinations", () => {
  expect(budgetLabel("under USD 100", 100, "USD")).toBe("Over budget");
  expect(budgetLabel("up to 100 USD", 100, "USD")).toBe("Within budget");
  for (const label of [
    budgetLabel("under $100", 10, "USD"),
    budgetLabel("under USD 100", null, "USD"),
    budgetLabel("under USD 100", 1, "XXX"),
  ])
    expect(label).toBe("Budget unconfirmed");
  expect(
    comparisonSettings({ shipToCountry: "US" }, "delivered to Thailand")
      .shipToCountry,
  ).toBeUndefined();
  expect(
    comparisonSettings({ shipToCountry: "TH" }, "delivered to Thailand")
      .shipToCountry,
  ).toBe("TH");
  expect(budgetLabel("no more than USD 100", 100, "USD")).toBe("Within budget");
  expect(budgetLabel("budget of USD 100", 101, "USD")).toBe("Over budget");
});
