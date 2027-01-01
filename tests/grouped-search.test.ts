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
it("keeps visible OEM code matches in the exact section", () => {
  const visible = {
    ...part("visible", "36011534"),
    visibleNumbers: ["36011726"],
    partNumber: "36011534",
  };
  const other = part("other", "99999999");
  const groups = groupResults({ rrr: [other, visible], code: "36011726" });
  expect(groups.map((group) => group.id)).toEqual([
    JSON.stringify(["rrr", "", "36011534", "Used", ""]),
    JSON.stringify(["rrr", "", "99999999", "Used", ""]),
  ]);
  expect(groups[0]?.kind === "parts" && groups[0].offers[0]?.itemId).toBe(
    "visible",
  );
});

it("keeps code-confirmed eBay offers ahead of possible matches", () => {
  const ebay = [
    {
      itemId: "possible",
      title: "Used lamp",
      url: "https://www.ebay.com/itm/possible",
      imageUrl: null,
      price: null,
      currency: null,
      condition: null,
      seller: null,
      shipping: null,
    },
    {
      itemId: "exact",
      title: "Used lamp OEM 36011726",
      url: "https://www.ebay.com/itm/exact",
      imageUrl: null,
      price: null,
      currency: null,
      condition: null,
      seller: null,
      shipping: null,
    },
  ];
  const groups = groupResults({ ebay, code: "36011726" });
  expect(
    groups.map((group) => (group.kind === "ebay" ? group.item.itemId : "")),
  ).toEqual(["exact", "possible"]);
});

it("labels manufacturer and visible code matches without claiming fitment", () => {
  const visible = groupResults({
    rrr: [
      {
        ...part("visible", "36011534"),
        visibleNumbers: ["36011726"],
        partNumber: "36011534",
      },
    ],
    code: "36011726",
  })[0];
  if (!visible || visible.kind !== "parts") throw Error("missing group");
  const visibleSummary = groupSummary(visible, {
    home: { displayCurrency: "USD" },
    budget: "",
    costs: {},
    code: "36011726",
  });
  expect(visibleSummary.summary).toContain("Visible listing code matches search");
  expect(visibleSummary.summary).toContain("Fitment unverified");
  expect(visibleSummary.rows[0]?.detail).toContain(
    "Visible listing code matches search",
  );
  expect(visibleSummary.rows[0]?.detail).not.toContain(
    "Manufacturer code matches search",
  );

  const manufacturer = groupResults({
    rrr: [{ ...part("manufacturer", "36011726"), visibleNumbers: [] }],
    code: "36011726",
  })[0];
  if (!manufacturer || manufacturer.kind !== "parts")
    throw Error("missing group");
  const manufacturerSummary = groupSummary(manufacturer, {
    home: { displayCurrency: "USD" },
    budget: "",
    costs: {},
    code: "36011726",
  });
  expect(manufacturerSummary.summary).toContain(
    "Manufacturer code matches search",
  );
  expect(manufacturerSummary.rows[0]?.detail).toContain(
    "Manufacturer code matches search",
  );
});

it("uses the lead offer's own code match in the RRR summary", () => {
  const group = groupResults({
    rrr: [
      {
        ...part("lower", "36011534"),
        price: 60,
        visibleNumbers: [],
        partNumber: "36011534",
      },
      {
        ...part("higher", "36011534"),
        price: 100,
        visibleNumbers: ["36011726"],
        partNumber: "36011534",
      },
    ],
    code: "36011726",
  })[0];
  if (!group || group.kind !== "parts") throw Error("missing group");
  const summary = groupSummary(group, {
    home: { displayCurrency: "EUR" },
    budget: "",
    costs: {},
    code: "36011726",
  });
  if (summary.kind !== "parts") throw Error(summary.kind);
  expect(summary.rows.map((row) => row.item.itemId)).toEqual([
    "lower",
    "higher",
  ]);
  expect(summary.summary).toContain("Check OEM code");
  expect(summary.summary).not.toContain("code matches search");
  expect(summary.rows[0]?.detail).toContain("Check OEM code against search");
  expect(summary.rows[1]?.detail).toContain(
    "Visible listing code matches search",
  );
});

it("scopes manual RRR delivery estimates to the destination country", () => {
  const group = groupResults({
    rrr: [
      { ...part("a", "36011726"), price: 100, visibleNumbers: [] },
    ],
    code: "36011726",
  })[0];
  if (!group || group.kind !== "parts") throw Error("missing group");
  const costs = { "a@TH": "20", "a@SG": "50", a: "99" };
  const th = groupSummary(group, {
    home: { displayCurrency: "EUR", shipToCountry: "TH" },
    budget: "",
    costs,
    code: "36011726",
  });
  const sg = groupSummary(group, {
    home: { displayCurrency: "EUR", shipToCountry: "SG" },
    budget: "",
    costs: { "a@TH": "20" },
    code: "36011726",
  });
  expect(th.rows[0]?.detail).toContain("Manual estimate €120.00 to TH");
  expect(th.summary).toContain("Est. €120.00 to TH");
  expect(sg.rows[0]?.detail).not.toContain("Manual estimate");
  expect(sg.rows[0]?.detail).not.toContain("€99");
  expect(sg.summary).not.toContain("Est. €");
});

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
