import { expect, it } from "vitest";
import { searchCatalog } from "@shared/catalog";
import { searchTerms } from "../lib/grouped-search";
import { alternatePartsQueries, usedOffers } from "../shared/ebay-search";
import { createEbaySearch } from "../server/ebay-search";
import { matchesPartCode } from "../shared/search-match";

it.each([
  "Cheap 24-port 10G switch delivered to Thailand",
  "affordable 24 port 10GbE switch",
  "24-port 10 gigabit switch under USD 600",
])("links port count and speed for %s", (q) => {
  expect(searchCatalog(q).map((p) => p.id)).toEqual(["mikrotik-crs326-24s"]);
  expect(searchTerms(q).priceSensitive).toBe(true);
});
it("recognizes ERAD synonyms while preserving qualifiers, make and exact codes", () => {
  expect(alternatePartsQueries("2017 Volvo XC90 ERAD complete unit")).toContain(
    "2017 Volvo XC90 rear drive unit complete unit",
  );
  expect(
    alternatePartsQueries("2017 Volvo XC90 electric rear axle drive"),
  ).toContain("2017 Volvo XC90 ERAD");
  expect(alternatePartsQueries("2017 Toyota Camry ERAD")).toEqual([]);
  expect(searchTerms("OEM 36011726").terms).toBe("36011726");
  expect(
    matchesPartCode("81150 06B60", "Used lamp OEM 81150-06B60 tested"),
  ).toBe(true);
  expect(matchesPartCode("81150 06B60", "Used lamp 81150-06B60-A")).toBe(
    false,
  );
  expect(matchesPartCode("36011726", "OEM 360117260")).toBe(false);
  expect(
    searchTerms("2017 Volvo XC90 ERAD, used only, delivered to Thailand"),
  ).toMatchObject({ terms: "2017 Volvo XC90 ERAD", condition: "used" });
  expect(searchTerms("2017 Volvo XC90 refurbished ERAD")).toMatchObject({
    terms: "2017 Volvo XC90 ERAD",
    condition: "refurbished",
  });
});
it("isolates marketplace condition filters and drops broken, new and unknown items", async () => {
  const calls: URL[] = [];
  const search = createEbaySearch({
    clientId: "fake",
    clientSecret: "fake",
    render: async () => "",
    fetch: async (url) => {
      if (String(url).endsWith("/token"))
        return Response.json({ access_token: "test", expires_in: 300 });
      calls.push(new URL(String(url)));
      return Response.json({
        itemSummaries: [
          "Used",
          "Seller refurbished",
          "New",
          "For parts or not working",
          undefined,
          "Certified - Refurbished",
        ].map((condition, n) => ({
          title: "Motor",
          condition,
          itemWebUrl: `https://www.ebay.com/itm/${n + 1}`,
        })),
      });
    },
  });
  for (const [partCondition, ids] of [
    ["used", ["1"]],
    ["both", ["1", "2", "6"]],
    ["refurbished", ["2", "6"]],
  ] as const) {
    const result = await search("motor", { usedParts: true, partCondition });
    expect(
      result.kind === "results" && result.listings.map((i) => i.itemId),
    ).toEqual(ids);
    if (partCondition === "both")
      expect(usedOffers(result)).toMatchObject({ listings: [{ itemId: "1" }] });
  }
  expect(calls).toHaveLength(3);
  expect(calls[0].searchParams.get("filter")).toBe("conditionIds:{3000}");
  expect(calls[2].searchParams.get("filter")).not.toContain("3000");
});
it("keeps hyphenated part identifiers intact", () => {
  expect(alternatePartsQueries("2017 Volvo XC90 ERAD-36011726")).toEqual([]);
});
it("binds implicit port counts and rejects separate uplinks", () => {
  expect(searchCatalog("cheap 24 10GbE switch").map((p) => p.id)).toEqual([
    "mikrotik-crs326-24s",
  ]);
});
it("does not skip over a different port speed", () => {
  const [p] = searchCatalog("CRS326-24S+2Q+RM");
  expect(
    searchCatalog("24-port 10G switch", [
      { ...p, description: "24-port Gigabit + 10G uplink" },
    ]),
  ).toEqual([]);
});
it("keeps available offers and signals regional throttling", async () => {
  const search = createEbaySearch({
    worldwide: true,
    clientId: "test",
    clientSecret: "test",
    render: async () => "",
    fetch: async (url, init) => {
      if (String(url).endsWith("/token"))
        return Response.json({ access_token: "token", expires_in: 300 });
      if (
        new Headers(init?.headers).get("X-EBAY-C-MARKETPLACE-ID") === "EBAY_GB"
      )
        return new Response(null, { status: 429 });
      return Response.json({
        itemSummaries: [
          {
            title: "Motor",
            condition: "Used",
            itemWebUrl: "https://www.ebay.com/itm/1",
          },
        ],
      });
    },
  });
  expect(await search("motor", { usedParts: true })).toMatchObject({
    kind: "results",
    listings: [{ itemId: "1" }],
    stopExpansion: true,
  });
});
