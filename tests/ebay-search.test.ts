import { describe, expect, it, vi } from "vitest";
import { createEbaySearch, mapEbaySearchResponse, parseEbaySearchPage } from "../server/ebay-search";

const card = (id: string, title: string, price = "US $1,200.00") => `<li class="s-card"><a href="https://www.ebay.com/itm/${id}?tracking=x"><div class="s-card__title">${title}</div><img src="https://i.ebayimg.com/a.jpg"></a><span class="s-card__price">${price}</span><div class="s-card__subtitle">Brand New</div></li>`;
const page = `<html><title>RTX5090 for sale | eBay</title><ul>${card("123456", "Shop on eBay")}${card("178212205608", "RTX5090")}${card("987654321", "RTX5090 used", "THB65,000.00")}</ul></html>`;
const apiResult = { total: 1, itemSummaries: [{ itemWebUrl: "https://www.ebay.com/itm/178212205608?x=y", title: "RTX5090", price: { value: "1200.00", currency: "USD" }, seller: { username: "seller" }, condition: "New", image: { imageUrl: "https://i.ebayimg.com/a.jpg" } }] };

describe("eBay search normalization", () => {
  it("isolates listing data and removes placeholder cards", () => {
    const result = parseEbaySearchPage(page);
    expect(result.kind).toBe("results");
    if (result.kind !== "results") throw new Error("missing results");
    expect(result.listings).toHaveLength(2);
    expect(result.listings[0]).toMatchObject({ itemId: "178212205608", price: 1200, currency: "USD", title: "RTX5090" });
    expect(result.listings[1]).toMatchObject({ itemId: "987654321", price: 65000, currency: "THB" });
    expect(result.listings[0]?.url).toBe("https://www.ebay.com/itm/178212205608");
  });

  it("strips listing badges and reads condition/seller from attribute rows", () => {
    const html = `<li class="s-card"><a href="https://www.ebay.com/itm/178212205608"><div class="s-card__title">New ListingRTX5090</div></a><span class="s-card__price">THB65,000.00</span><div class="s-card__attribute-row"><span>Brand New</span></div><div class="s-card__footer--row"><span>seller 99.8% positive (26.8K)</span></div></li>`;
    const result = parseEbaySearchPage(html);
    if (result.kind !== "results") throw new Error("missing results");
    expect(result.listings[0]).toMatchObject({ title: "RTX5090", condition: "Brand New", seller: "seller 99.8% positive (26.8K)" });
  });

  it("does not guess a currency for dollar-only prices or a range", () => {
    const result = parseEbaySearchPage(card("178212205608", "Card", "$900.00 to $1,200.00"));
    expect(result.kind).toBe("results");
    if (result.kind === "results") expect(result.listings[0]).toMatchObject({ price: null, currency: null });
  });

  it("deduplicates and rejects foreign links and variation selectors", () => {
    const result = parseEbaySearchPage(`${page}${card("178212205608", "duplicate")}${card("999", "unsafe").replace("www.ebay.com", "www.ebay.com.evil.test")}${card("888", "variant").replace("tracking=x", "var=123")}`);
    if (result.kind !== "results") throw new Error("missing results");
    expect(result.listings).toHaveLength(2);
  });

  it("distinguishes verified empty results, blocked pages, and unreadable HTML", () => {
    expect(parseEbaySearchPage('<h1 class="srp-controls__count-heading">0 results</h1>')).toEqual({ kind: "empty", source: "browser" });
    expect(parseEbaySearchPage("<title>Pardon our interruption</title>")).toEqual({ kind: "unavailable", reason: "blocked" });
    expect(parseEbaySearchPage("<html>unexpected markup</html>")).toEqual({ kind: "unavailable", reason: "unreadable" });
  });

  it("maps API offers and preserves original currency", () => {
    expect(mapEbaySearchResponse(apiResult)).toMatchObject({ kind: "results", source: "api", listings: [{ itemId: "178212205608", price: 1200, currency: "USD", seller: "seller" }] });
    expect(mapEbaySearchResponse({ total: 0 })).toEqual({ kind: "empty", source: "api" });
    expect(mapEbaySearchResponse({ errors: [{ message: "denied" }] })).toEqual({ kind: "unavailable", reason: "unreadable" });
  });
});

describe("eBay provider", () => {
  it("isolates car parts from normal searches and drops new, unknown and broken offers",async()=>{
    const render=vi.fn(async (_url:string)=>[card("123","New light"),card("124","Used light").replace("Brand New","Used"),card("125","Damaged").replace("Brand New","For parts or not working"),card("126","Unknown").replace("Brand New","")].join(""));
    const search=createEbaySearch({fetch,render});
    await search("light");
    const result=await search("light",{usedParts:true});
    expect(render).toHaveBeenCalledTimes(2);
    const url=new URL(render.mock.calls[1][0]);
    expect(url.searchParams.get("_sacat")).toBe("6030");
    expect(url.searchParams.get("LH_ItemCondition")).toBe("3000");
    expect(result).toMatchObject({kind:"results",listings:[{title:"Used light"}]});
  });
  it("limits API requests to used car and truck parts",async()=>{
    const urls:string[]=[];
    const search=createEbaySearch({clientId:"test",clientSecret:"test",render:async()=>"",fetch:async input=>{
      urls.push(String(input)); return Response.json(urls.length===1?{access_token:"test",expires_in:7200}:apiResult);
    }});
    expect(await search("headlamp",{usedParts:true})).toMatchObject({kind:"empty"});
    const params=new URL(urls[1]).searchParams;
    expect(params.get("filter")).toBe("conditionIds:{3000}");
    expect(params.get("category_ids")).toBe("6030");
  });
  it("uses browser fallback without credentials, coalesces requests, and caches results", async () => {
    const render = vi.fn(async (_url: string) => page);
    const fetcher = vi.fn();
    const search = createEbaySearch({ fetch: async () => { fetcher(); throw new Error("unexpected fetch"); }, render });
    const [a, b] = await Promise.all([search("rtx5090"), search("rtx5090")]);
    expect(a).toEqual(b);
    expect(render).toHaveBeenCalledTimes(1);
    expect(fetcher).not.toHaveBeenCalled();
    await search("RTX5090");
    expect(render).toHaveBeenCalledTimes(1);
    const url = new URL(render.mock.calls[0]?.[0] ?? "");
    expect(url.origin).toBe("https://www.ebay.com");
    expect(url.searchParams.get("_nkw")).toBe("rtx5090");
  });

  it("keeps hostile query text in a query parameter", async () => {
    const render = vi.fn(async (_url: string) => page);
    await createEbaySearch({ fetch, render })("https://localhost/private&redirect=evil");
    const url = new URL(render.mock.calls[0]?.[0] ?? "");
    expect(url.hostname).toBe("www.ebay.com");
    expect(url.searchParams.get("_nkw")).toBe("https://localhost/private&redirect=evil");
    expect(url.searchParams.has("redirect")).toBe(false);
  });

  it("uses server-only OAuth and reuses its token for different queries", async () => {
    const requests: { url: string; init?: RequestInit }[] = [];
    const fetcher: typeof fetch = async (input, init) => {
      const url = String(input);
      requests.push({ url, init });
      return Response.json(url.endsWith("/token") ? { access_token: "test-token", expires_in: 7200 } : apiResult);
    };
    const render = vi.fn(async (_url: string) => page);
    const search = createEbaySearch({ fetch: fetcher, render, clientId: "test-id", clientSecret: "test-secret" });
    expect((await search("gpu")).kind).toBe("results");
    await search("router");
    expect(requests.filter((request) => request.url.endsWith("/token"))).toHaveLength(1);
    expect(requests[1]?.init?.headers).toMatchObject({ Authorization: "Bearer test-token", "X-EBAY-C-MARKETPLACE-ID": "EBAY_US" });
    expect(render).not.toHaveBeenCalled();
  });

  it("falls back on rejected API credentials and never reports an outage as empty", async () => {
    const fetcher: typeof fetch = async () => new Response("denied", { status: 403 });
    const search = createEbaySearch({ fetch: fetcher, render: async () => { throw new Error("blocked"); }, clientId: "test-id", clientSecret: "test-secret" });
    expect(await search("gpu")).toEqual({ kind: "unavailable", reason: "network" });
  });

  // Sandbox keysets only work against the sandbox hosts. Hardcoding the
  // production URLs meant a developer could not test a sandbox keyset at all.
  it("uses the sandbox hosts when the environment is sandbox", async () => {
    const requests: string[] = [];
    const fetcher: typeof fetch = async (input) => {
      const url = String(input);
      requests.push(url);
      return Response.json(
        url.endsWith("/token")
          ? { access_token: "sandbox-token", expires_in: 7200 }
          : apiResult,
      );
    };
    const search = createEbaySearch({
      fetch: fetcher,
      render: async () => page,
      clientId: "sandbox-id",
      clientSecret: "sandbox-secret",
      environment: "sandbox",
    });
    await search("gpu");
    expect(requests[0]).toBe("https://api.sandbox.ebay.com/identity/v1/oauth2/token");
    expect(requests[1]).toContain("https://api.sandbox.ebay.com/buy/browse/v1/item_summary/search");
  });

  it("accepts sandbox item URLs when mapping a sandbox response", () => {
    const sandboxResult = {
      total: 1,
      itemSummaries: [
        {
          itemWebUrl:
            "http://www.sandbox.ebay.com/itm/Test-Router-/110531452595?hash=item19bc301eb3",
          title: "Test Router",
          price: { value: "99.00", currency: "USD" },
        },
      ],
    };
    expect(
      mapEbaySearchResponse(sandboxResult, { environment: "sandbox" }),
    ).toMatchObject({
      kind: "results",
      source: "api",
      listings: [
        {
          itemId: "110531452595",
          url: "https://www.sandbox.ebay.com/itm/110531452595",
        },
      ],
    });
    // Production mapping must still reject sandbox links.
    expect(mapEbaySearchResponse(sandboxResult)).toEqual({
      kind: "unavailable",
      reason: "unreadable",
    });
  });

  it("does not fall back to the production page in sandbox mode", async () => {
    const render = vi.fn(async () => page);
    const rejected = createEbaySearch({
      fetch: async () => new Response("denied", { status: 403 }),
      render,
      clientId: "sandbox-id",
      clientSecret: "sandbox-secret",
      environment: "sandbox",
    });
    expect(await rejected("gpu")).toEqual({
      kind: "unavailable",
      reason: "credentials",
    });

    const missing = createEbaySearch({
      fetch,
      render,
      environment: "sandbox",
    });
    expect(await missing("gpu")).toEqual({
      kind: "unavailable",
      reason: "not_configured",
    });
    expect(render).not.toHaveBeenCalled();
  });

  // Without a keyset, every search pays a browser render that eBay blocks in
  // production. Repeating that on every query is slow and pointless; back off
  // for a short cooldown, then try again.
  it("backs off the browser after a blocked response", async () => {
    const render = vi.fn(async () => "<title>Pardon our interruption</title>");
    const search = createEbaySearch({ fetch, render });
    expect((await search("gpu")).kind).toBe("unavailable");
    const second = await search("router");
    expect(second).toEqual({ kind: "unavailable", reason: "blocked" });
    expect(render).toHaveBeenCalledTimes(1);
  });

  it("lets a manual retry bypass the blocked cooldown", async () => {
    const render = vi.fn(async () => "<title>Pardon our interruption</title>");
    const search = createEbaySearch({ fetch, render });
    await search("gpu");
    await search("router");
    expect(render).toHaveBeenCalledTimes(1);
    await search("router", { force: true });
    expect(render).toHaveBeenCalledTimes(2);
  });
});
