import { expect, it, vi } from "vitest";
import {
  createEbaySearch,
  mapEbaySearchResponse,
  parseEbaySearchPage,
} from "../server/ebay-search";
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
  expect(
    alternatePartsQueries("2018 Ford Focus front wing"),
  ).toContain("2018 Ford Focus front fender");
  expect(alternatePartsQueries("2019 BMW 320i grille")).toContain(
    "2019 BMW 320i grill",
  );
  expect(alternatePartsQueries("2019 BMW 320i drive shaft")).toContain(
    "2019 BMW 320i driveshaft",
  );
  expect(alternatePartsQueries("2019 Ford Fiesta wheel bearing")).toContain(
    "2019 Ford Fiesta hub bearing",
  );
  expect(
    alternatePartsQueries("2020 Toyota Corolla rear light"),
  ).toContain("2020 Toyota Corolla taillight");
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
it("maps the cheapest structured shipping option and keeps free separate from unknown", () => {
  const result = mapEbaySearchResponse(
    {
      itemSummaries: [
        {
          itemWebUrl: "https://www.ebay.com/itm/1",
          title: "Camera",
          price: { value: "100", currency: "USD" },
          shippingOptions: [
            { shippingCost: { value: "25.00", currency: "USD" } },
            {
              shippingCost: { value: "0.00", currency: "USD" },
              shippingCostType: "FIXED",
            },
            { shippingCost: { value: "10.00", currency: "USD" } },
          ],
        },
        {
          itemWebUrl: "https://www.ebay.com/itm/2",
          title: "Lens",
          price: { value: "80", currency: "USD" },
          shippingOptions: [
            {
              shippingCost: { value: "12.5", currency: "USD" },
              shippingCostType: "CALCULATED",
              shipToLocationUsedForEstimate: { country: "th" },
            },
          ],
        },
        {
          itemWebUrl: "https://www.ebay.com/itm/3",
          title: "Tripod",
          price: { value: "30", currency: "USD" },
        },
      ],
    },
    { shipToCountry: "TH" },
  );
  expect(result.kind).toBe("results");
  if (result.kind !== "results") return;
  expect(result.listings[0]).toMatchObject({
    shipping: "Free shipping",
    shippingQuote: {
      cost: 0,
      currency: "USD",
      type: "fixed",
      destination: "TH",
    },
  });
  expect(result.listings[1]).toMatchObject({
    shipping: "12.5 USD",
    shippingQuote: {
      cost: 12.5,
      currency: "USD",
      type: "calculated",
      destination: "TH",
    },
  });
  expect(result.listings[2].shipping).toBeNull();
  expect(result.listings[2].shippingQuote).toBeUndefined();
});

it("parses free and paid browser fallback shipping separately", () => {
  const html = `<title>eBay</title>
    <div class="s-card">
      <a href="https://www.ebay.com/itm/10">Camera</a>
      <div class="s-card__title">Camera</div>
      <div class="s-card__price">US $100.00</div>
      <div class="s-card__shipping">Free delivery</div>
    </div>
    <div class="s-card">
      <a href="https://www.ebay.com/itm/11">Lens</a>
      <div class="s-card__title">Lens</div>
      <div class="s-card__price">US $50.00</div>
      <div class="s-card__shipping">+ US $12.50 shipping</div>
    </div>`;
  const result = parseEbaySearchPage(html);
  expect(result.kind).toBe("results");
  if (result.kind !== "results") return;
  expect(result.listings[0].shippingQuote).toMatchObject({
    cost: 0,
    currency: "USD",
    destination: null,
  });
  expect(result.listings[1].shippingQuote).toMatchObject({
    cost: 12.5,
    currency: "USD",
    destination: null,
  });
});

it("requests destination shipping context and caches each destination separately", async () => {
  const calls: { url: URL; headers: Headers }[] = [];
  const search = createEbaySearch({
    clientId: "fake",
    clientSecret: "fake",
    render: async () => "",
    fetch: async (url, init) => {
      if (String(url).endsWith("/token"))
        return Response.json({ access_token: "token", expires_in: 300 });
      calls.push({ url: new URL(String(url)), headers: new Headers(init?.headers) });
      return Response.json({
        itemSummaries: [
          {
            title: "Camera",
            itemWebUrl: "https://www.ebay.com/itm/1",
            price: { value: "100", currency: "USD" },
            shippingOptions: [
              {
                shippingCost: { value: "15", currency: "USD" },
                shippingCostType: "CALCULATED",
              },
            ],
          },
        ],
      });
    },
  });
  const th = await search("camera", { shipToCountry: "th" });
  expect(calls[0].url.searchParams.get("filter")).toBe("deliveryCountry:TH");
  expect(calls[0].headers.get("X-EBAY-C-ENDUSERCTX")).toBe(
    "contextualLocation=country%3DTH",
  );
  expect(th).toMatchObject({
    kind: "results",
    listings: [
      {
        shipping: "15 USD",
        shippingQuote: { cost: 15, currency: "USD", destination: "TH" },
      },
    ],
  });
  await search("camera", { shipToCountry: "TH" });
  expect(calls).toHaveLength(1);
  const us = await search("camera", { shipToCountry: "US" });
  expect(calls).toHaveLength(2);
  expect(calls[1].url.searchParams.get("filter")).toBe("deliveryCountry:US");
  expect(calls[1].headers.get("X-EBAY-C-ENDUSERCTX")).toBe(
    "contextualLocation=country%3DUS",
  );
  expect(us).toMatchObject({
    kind: "results",
    listings: [{ shippingQuote: { destination: "US" } }],
  });
  await search("lamp", { usedParts: true, shipToCountry: "TH" });
  expect(calls[2].url.searchParams.get("filter")).toBe(
    "conditionIds:{3000},deliveryCountry:TH",
  );
});

it("sorts eBay offers by delivered total and keeps unknown shipping last", () => {
  const rows = [
    {
      itemId: "mismatch",
      title: "Wrong destination",
      url: "",
      imageUrl: null,
      price: 60,
      currency: "USD",
      condition: null,
      seller: null,
      shipping: "Free shipping",
      shippingQuote: {
        cost: 0,
        currency: "USD",
        type: "fixed" as const,
        destination: "US",
      },
    },
    {
      itemId: "unknown",
      title: "Unknown shipping",
      url: "",
      imageUrl: null,
      price: 50,
      currency: "USD",
      condition: null,
      seller: null,
      shipping: null,
    },
    {
      itemId: "expensive",
      title: "Expensive shipped",
      url: "",
      imageUrl: null,
      price: 100,
      currency: "USD",
      condition: null,
      seller: null,
      shipping: "20 USD",
      shippingQuote: {
        cost: 20,
        currency: "USD",
        type: "fixed" as const,
        destination: "TH",
      },
    },
    {
      itemId: "best",
      title: "Best delivered",
      url: "",
      imageUrl: null,
      price: 110,
      currency: "USD",
      condition: null,
      seller: null,
      shipping: "Free shipping",
      shippingQuote: {
        cost: 0,
        currency: "USD",
        type: "fixed" as const,
        destination: "TH",
      },
    },
  ];
  expect(
    orderEbayOffers(rows, "USD", convertPrice, { destination: "TH" }).map(
      (row) => row.itemId,
    ),
  ).toEqual(["best", "expensive", "unknown", "mismatch"]);
  expect(orderEbayOffers(rows, "USD", convertPrice).map((row) => row.itemId)).toEqual([
    "unknown",
    "mismatch",
    "expensive",
    "best",
  ]);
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
