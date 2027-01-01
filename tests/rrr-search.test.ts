import { describe, expect, it, vi } from "vitest";
import {
  compareRrrOffers,
  rrrCodeMatch,
  rrrCodeMatches,
} from "../shared/rrr-search";
import {
  createRrrSearch,
  searchRrr,
  parseRrrSearchPage,
  rrrSearchUrl,
} from "../server/rrr-search";
import {
  isMarketplaceInput,
  isMarketplaceKey,
  parseMarketplaceUrl,
} from "../shared/marketplace-url";
import {
  buildMarketplaceProduct,
  isAutomaticProduct,
  marketplaceBrandName,
  marketplaceCurrency,
  marketplaceShortName,
} from "../lib/marketplace";

const volvo = {
  id: 125233519,
  url: "https://rrr.lt/en/used-part/bdl122724-36011534-volvo-xc90-voltage-converter-inverter",
  slug: "bdl122724-36011534-volvo-xc90-voltage-converter-inverter",
  warranty: { numberOfDays: 365 },
  category: { name: "Voltage converter inverter" },
  images: [
    {
      url: "/bdl/0/0/0/1/2/2/7/2/4/e4ad92dd0cc019f29e6dc74f94370481-volvo_xc90.jpg",
    },
  ],
  price: { amount: "949.0800", currency: { currencyCode: "EUR" } },
  partNumbers: [
    { number: "36011534", __typename: "ManufacturerPartNumber" },
    { number: "36011726", __typename: "VisiblePartNumber" },
  ],
  vehicle: {
    description: "Volvo XC90<br> 2018, 235kw, 1969cm3 B4204T35",
    model: { name: "XC90", series: { manufacturer: { name: "Volvo" } } },
    attributes: [{ type: "YEARS", value: "2018" }],
  },
  seller: {
    title: "Växjö Bildemontering AB",
    country: { IsoAlpha2: "SE", name: "Sweden" },
  },
  quality: "USED",
  availability: "INSTANT",
};

function pageWith(edges: unknown[], totalCount = edges.length) {
  const payload = JSON.stringify({
    searchProducts: { totalCount, edges: edges.map((node) => ({ node })) },
  });
  const flight = `64:${payload}\n`;
  return `<html><script>self.__next_f.push([1,${JSON.stringify(flight)}])</script></html>`;
}

describe("RRR used-parts search", () => {
  it("respects an upstream block, including retries, without starting a browser", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 429 }))
      .mockResolvedValue(new Response(pageWith([volvo])));
    vi.stubGlobal("fetch", fetch);
    vi.doMock("../server/browser-render", () => ({
      renderWithBrowser: async () => {
        throw Error("browser timeout");
      },
    }));
    try {
      const blocked = { kind: "unavailable", reason: "blocked" };
      expect(await searchRrr("36011534")).toEqual(blocked);
      expect(await searchRrr("36011726", { force: true })).toEqual(blocked);
      expect(fetch).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(120001);
      expect(await searchRrr("36011726")).toMatchObject({ kind: "results" });
    } finally {
      vi.doUnmock("../server/browser-render");
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
  it("ranks only complete EUR estimates and keeps incomplete listings visible", () => {
    const result = parseRrrSearchPage(pageWith([volvo]));
    if (result.kind !== "results") throw new Error("missing fixture");
    const offers = ["", "50,92", "0", "-1", "1e4", "1.234"].map((extra, i) => ({
      ...result.listings[0]!,
      itemId: String(i),
      extra,
    }));
    const costs = Object.fromEntries(offers.map((o) => [o.itemId, o.extra]));
    expect(
      compareRrrOffers(offers, costs, true).map((o) => [
        o.item.itemId,
        o.total,
      ]),
    ).toEqual([
      ["2", 949.08],
      ["1", 1000],
      ["0", null],
      ["3", null],
      ["4", null],
      ["5", null],
    ]);
    expect(
      compareRrrOffers([{ ...offers[2]!, currency: "USD" }], costs, false)[0]
        ?.total,
    ).toBeNull();
    const destinationOffers = [{ ...offers[0]!, itemId: "a" }];
    const destinationCosts = { "a@TH": "20", "a@SG": "50", a: "99" };
    expect(
      compareRrrOffers(destinationOffers, destinationCosts, false, "TH")[0]
        ?.total,
    ).toBe(969.08);
    expect(
      compareRrrOffers(destinationOffers, destinationCosts, false, "SG")[0]
        ?.total,
    ).toBe(999.08);
    expect(
      compareRrrOffers(
        destinationOffers,
        { "a@TH": "20", a: "99" },
        false,
        "SG",
      )[0]?.total,
    ).toBeNull();
  });
  it("maps used listings from the embedded page data and excludes other qualities", () => {
    const html = pageWith(
      [
        volvo,
        {
          ...volvo,
          id: 2,
          slug: "other-part",
          url: "https://rrr.lt/en/used-part/other-part",
          quality: "NEW",
        },
        {
          ...volvo,
          id: 3,
          slug: "defect-part",
          url: "https://rrr.lt/en/used-part/defect-part",
          quality: "WITH_DEFECTS",
        },
      ],
      77,
    );
    const result = parseRrrSearchPage(html);
    expect(result).toMatchObject({ kind: "results", totalCount: 77 });
    if (result.kind !== "results") throw new Error("expected results");
    expect(result.listings).toEqual([
      expect.objectContaining({
        itemId: volvo.slug,
        manufacturerNumber: "36011534",
        visibleNumbers: ["36011726"],
        title: "Volvo XC90 · Voltage converter inverter · 36011534",
        url: volvo.url,
        imageUrl:
          "https://rrr.lt/bdl/0/0/0/1/2/2/7/2/4/e4ad92dd0cc019f29e6dc74f94370481-volvo_xc90.jpg",
        price: 949.08,
        currency: "EUR",
        condition: "Used",
        seller: "Växjö Bildemontering AB",
        sellerCountry: "SE",
        fitment: "Volvo XC90 2018, 235kw, 1969cm3 B4204T35",
        partNumber: "36011534",
        warrantyDays: 365,
      }),
    ]);
    const listing = result.listings[0]!;
    expect(rrrCodeMatch(listing, "36011534")).toBe("manufacturer");
    expect(rrrCodeMatch(listing, "36011726")).toBe("visible");
    expect(rrrCodeMatch(listing, "3601172")).toBe("none");
    expect(rrrCodeMatches(listing, "36011534")).toBe(true);
    expect(rrrCodeMatches(listing, "36011726")).toBe(true);
    expect(rrrCodeMatches(listing, "3601172")).toBe(false);
  });

  it("returns empty for zero results and surfaces blocked or unreadable pages", () => {
    expect(parseRrrSearchPage(pageWith([], 0))).toEqual({
      kind: "empty",
      source: "browser",
    });
    expect(parseRrrSearchPage("<title>Just a moment...</title>")).toMatchObject(
      { kind: "unavailable", reason: "blocked" },
    );
    expect(parseRrrSearchPage("<html>unexpected</html>")).toMatchObject({
      kind: "unavailable",
      reason: "unreadable",
    });
    expect(
      parseRrrSearchPage('<script>self.__next_f.push([1,"not json"])</script>'),
    ).toMatchObject({ kind: "unavailable", reason: "unreadable" });
  });

  it("uses the permitted exact-code search URL", () => {
    expect(rrrSearchUrl("36011726")).toBe(
      "https://rrr.lt/en/search?q=36011726&exact=1",
    );
    expect(rrrSearchUrl("81150 06B60")).toBe(
      "https://rrr.lt/en/search?q=81150%2006B60&exact=1",
    );
  });

  it("caches and coalesces RRR browser searches", async () => {
    const render = vi.fn(async (_url: string) => pageWith([volvo]));
    const search = createRrrSearch({ render });
    const [a, b] = await Promise.all([search("36011726"), search("36011726")]);
    expect(a).toEqual(b);
    expect(render).toHaveBeenCalledTimes(1);
    expect(render.mock.calls[0]?.[0]).toBe(
      "https://rrr.lt/en/search?q=36011726&exact=1",
    );
    await search("36011726");
    expect(render).toHaveBeenCalledTimes(1);
    await search("81150-06B60");
    expect(render).toHaveBeenCalledTimes(2);
  });

  it("recognizes RRR listing URLs and tracks them as manual EUR marketplace products", () => {
    const parsed = parseMarketplaceUrl(`${volvo.url}?utm_source=test`);
    expect(parsed).toEqual({
      kind: "product",
      identity: {
        platform: "rrr",
        region: "LT",
        itemId: volvo.slug,
        canonicalUrl: volvo.url,
      },
    });
    if (parsed.kind !== "product")
      throw new Error("expected RRR product identity");
    expect(isMarketplaceInput(volvo.url)).toBe(true);
    expect(isMarketplaceKey(`rrr-lt-${volvo.slug}`)).toBe(true);
    expect(
      parseMarketplaceUrl("https://rrr.lt.evil.test/en/used-part/abcde"),
    ).toEqual({ kind: "invalid" });
    expect(parseMarketplaceUrl("https://rrr.lt/en/car/abcde")).toEqual({
      kind: "invalid",
    });

    const product = buildMarketplaceProduct({
      identity: parsed.identity,
      name: "Volvo XC90 · Voltage converter inverter · 36011534",
      partSearch: "36011534",
      variant: "Used · 36011534",
      seller: "Växjö Bildemontering AB",
      price: "949.08",
    });
    expect(product).toMatchObject({
      id: `rrr-lt-${volvo.slug}`,
      modelNumber: `rrr-lt-${volvo.slug}`,
      category: "Used car parts",
      marketplace: { platform: "rrr", monitoringStatus: "manual" },
      listings: [
        {
          distributorId: `rrr-lt-${volvo.slug}`,
          price: 949.08,
          currency: "EUR",
          priceSource: "manual",
        },
      ],
    });
    expect(isAutomaticProduct(product)).toBe(false);
    expect(marketplaceBrandName("rrr")).toBe("RRR");
    expect(marketplaceShortName("rrr")).toBe("RRR Europe");
    expect(marketplaceCurrency("rrr")).toBe("EUR");
  });

  it("rejects URL-like input instead of forwarding arbitrary pages", async () => {
    const render = vi.fn();
    const search = createRrrSearch({ render });
    expect(await search("https://rrr.lt/en/search?q=1")).toMatchObject({
      kind: "unavailable",
      reason: "unreadable",
    });
    expect(await search("x")).toMatchObject({
      kind: "unavailable",
      reason: "unreadable",
    });
    expect(render).not.toHaveBeenCalled();
  });
});
