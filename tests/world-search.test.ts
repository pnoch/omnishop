import { expect, it, vi } from "vitest";
import { createEbaySearch } from "../server/ebay-search";
import { convertPrice } from "@shared/currency";
import {
  regionalSearchLinks,
  orderEbayOffers,
  alternatePartsQueries,
} from "../shared/ebay-search";
it("retains the vehicle in Volvo ERAD refinements and never assumes an OEM fit", () => {
  expect(alternatePartsQueries("2017 Volvo XC90 ERAD")).toContain(
    "2017 Volvo XC90 electric rear axle drive",
  );
  expect(alternatePartsQueries("36011726")).toEqual([]);
  expect(alternatePartsQueries("2017 Toyota Camry ERAD")).toEqual([]);
});
it("expands common vehicle part names while preserving qualifiers and makes", () => {
  expect(
    alternatePartsQueries("2018 Ford Focus front left headlight"),
  ).toContain("2018 Ford Focus front left headlamp");
  expect(
    alternatePartsQueries("2018 Ford Focus front left headlight"),
  ).toContain("2018 Ford Focus front left head light");
  expect(alternatePartsQueries("2015 Honda Civic windscreen")).toContain(
    "2015 Honda Civic windshield",
  );
  expect(alternatePartsQueries("2020 Land Rover Defender bonnet")).toContain(
    "2020 Land Rover Defender hood",
  );
  expect(alternatePartsQueries("headlight")).toEqual([]);
  expect(alternatePartsQueries("2018 Ford Focus 81150-06B60")).toEqual([]);
});

function provider(responses: Record<string, unknown>) {
  const calls: string[] = [];
  const render = vi.fn(async () => "<title>Access denied</title>");
  const search = createEbaySearch({
    worldwide: true,
    clientId: "sample",
    clientSecret: "sample",
    render,
    fetch: async (url, init) => {
      if (String(url).endsWith("/token"))
        return Response.json({ access_token: "token", expires_in: 300 });
      const market = new Headers(init?.headers).get("X-EBAY-C-MARKETPLACE-ID")!;
      calls.push(market);
      return responses[market]
        ? Response.json(responses[market])
        : new Response(null, { status: 503 });
    },
  });
  return { calls, render, search };
}
const offer = (domain: string, id: number, condition = "Used") => ({
  itemWebUrl: `https://www.ebay.${domain}/itm/${id}`,
  title: "Volvo motor",
  condition,
  itemLocation: { country: "SE" },
  price: { value: "120", currency: "GBP" },
});
it("merges by item ID, preserves regional links and reports missing sources", async () => {
  const { search, calls, render } = provider({
    EBAY_US: { itemSummaries: [offer("com", 1)] },
    EBAY_GB: {
      itemSummaries: [
        offer("co.uk", 1),
        offer("co.uk", 2),
        offer("co.uk.evil.org", 3),
        offer("co.uk", 4, "New"),
      ],
    },
    EBAY_CA: { total: 0 },
  });
  const result = await search("motor", { usedParts: true });
  expect(calls.sort()).toEqual(["EBAY_AU", "EBAY_CA", "EBAY_GB", "EBAY_US"]);
  expect(result.kind).toBe("results");
  if (result.kind !== "results") return;
  expect(result.listings.map((x) => x.itemId)).toEqual(["1", "2"]);
  expect(result.listings[1]).toMatchObject({
    market: "GB",
    country: "SE",
    url: "https://www.ebay.com/itm/2",
    regionalUrl: "https://www.ebay.co.uk/itm/2",
  });
  expect(result.unavailableMarkets).toEqual(["AU"]);
  expect(render).not.toHaveBeenCalled();
  await search("motor", { usedParts: true });
  expect(calls).toHaveLength(4);
});
it("keeps international results when US fails and never reports a partial outage as empty", async () => {
  expect(
    await provider({ EBAY_AU: { itemSummaries: [offer("com.au", 7)] } }).search(
      "motor",
    ),
  ).toMatchObject({ kind: "results", listings: [{ market: "AU" }] });
  expect((await provider({ EBAY_US: { total: 0 } }).search("motor")).kind).toBe(
    "unavailable",
  );
});
it("shares the first 20 slots across full pages and distinguishes seller location from market", async () => {
  const page = (domain: string, start: number) => ({
    itemSummaries: Array.from({ length: 20 }, (_, i) =>
      offer(domain, start + i),
    ),
  });
  const result = await provider({
    EBAY_US: page("com", 1),
    EBAY_GB: page("co.uk", 101),
    EBAY_CA: page("ca", 201),
    EBAY_AU: page("com.au", 301),
  }).search("motor");
  expect(result.kind).toBe("results");
  if (result.kind === "results") {
    expect(result.listings).toHaveLength(20);
    expect(result.listings.slice(0, 4).map((row) => row.market)).toEqual([
      "US",
      "GB",
      "CA",
      "AU",
    ]);
    expect(result.listings.every((row) => row.country === "SE")).toBe(true);
  }
});
it("reports rejected credentials accurately across markets", async () => {
  const search = createEbaySearch({
    worldwide: true,
    clientId: "sample",
    clientSecret: "sample",
    render: async () => "",
    fetch: async (url) =>
      String(url).endsWith("/token")
        ? Response.json({ access_token: "sample", expires_in: 300 })
        : new Response(null, { status: 401 }),
  });
  expect(await search("router")).toEqual({
    kind: "unavailable",
    reason: "credentials",
  });
});
it("compares listed prices across currencies and puts missing rates last", () => {
  const rows = ["XXX", "USD", "THB"].map((currency, i) => ({
    itemId: String(i),
    title: "x",
    price: i === 2 ? 500 : 100,
    currency,
    url: "",
    shipping: null,
    condition: null,
    seller: null,
    imageUrl: null,
  }));
  expect(
    orderEbayOffers(rows, "USD", convertPrice).map((r) => r.currency),
  ).toEqual(["THB", "USD", "XXX"]);
  expect(rows[0].currency).toBe("XXX");
});
it("preserves used condition and special characters in regional searches", () => {
  const links = regionalSearchLinks("ERAD + motor & lamp", true);
  expect(links.map((l) => new URL(l.url).hostname)).toEqual([
    "www.ebay.co.uk",
    "www.ebay.ca",
    "www.ebay.com.au",
  ]);
  for (const link of links) {
    const params = new URL(link.url).searchParams;
    expect(params.get("_nkw")).toBe("ERAD + motor & lamp");
    expect(params.get("LH_ItemCondition")).toBe("3000");
  }
});
