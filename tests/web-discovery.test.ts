import { it, expect, vi } from "vitest";
import { createWebDiscovery } from "../server/web-discovery";
import { webQuery } from "../shared/web-discovery";

it("extracts unambiguous structured prices and promotes exact models without treating snippets as stock", async () => {
  const rows = [
    "CRS326-24G-2S+RM",
    "CRS326-24S+2Q+RM",
    "Other",
    "Unrelated",
  ].map((name, i) => {
    const url = `https://shop.example.com/${i}`;
    return {
      url,
      title: name,
      description: "$1 in stock",
      product: {
        type: "Product",
        name,
        offers: [
          {
            url: i === 2 ? "https://other.example.org" : url,
            price: i === 3 ? "10-20" : "199.99",
            priceCurrency: "USD",
          },
        ],
      },
    };
  });
  const search = createWebDiscovery({
    key: "test",
    spend: () => true,
    fetcher: async () => Response.json({ web: { results: rows } }),
  });
  const result = await search("CRS326-24S+2Q+RM");
  if (result.kind !== "results") throw Error(result.kind);
  expect(result.links[0]).toMatchObject({
    title: "CRS326-24S+2Q+RM",
    listed: { price: 199.99, currency: "USD" },
  });
  expect(result.links[0]).not.toHaveProperty("stockStatus");
  expect(result.links.slice(2).every((x) => !x.listed)).toBe(true);
});

it("only searches valid product text and keeps the original specifications", () => {
  expect(webQuery(" 24 port   SFP+ under $600 ")).toBe(
    "24 port SFP+ under $600",
  );
  for (const value of [
    "a",
    "VIN: YV1AB123456789012",
    "https://store.example/",
    "person@example.com",
    "x".repeat(201),
  ])
    expect(webQuery(value)).toBeNull();
});
it("spends once for simultaneous requests and only returns unique public HTTPS links", async () => {
  const spend = vi.fn(() => true);
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({
      web: {
        results: [
          {
            url: "https://shop.example.com/p#details",
            title: "<b>Switch</b>",
            description: "unverified $99",
          },
          ...[
            "https://shop.example.com/p",
            "http://shop.example.com",
            "https://u:p@example.com",
            "https://127.0.0.1/",
            "https://[::1]",
            "https://test.local",
            "javascript:alert(1)",
          ].map((url) => ({ url, title: "drop" })),
        ],
      },
    }),
  );
  const search = createWebDiscovery({ key: "test-key", spend, fetcher });
  const [a, b] = await Promise.all([
    search("SFP+ 24 ports"),
    search("SFP+ 24 ports"),
  ]);
  expect(a).toEqual(b);
  expect(spend).toHaveBeenCalledTimes(1);
  expect(a).toEqual({
    kind: "results",
    links: [
      {
        title: "Switch",
        url: "https://shop.example.com/p",
        host: "shop.example.com",
      },
    ],
  });
  const [url, init] = fetcher.mock.calls[0];
  expect(url).toBe("https://api.search.brave.com/res/v1/web/search");
  expect(init).toMatchObject({
    method: "POST",
    redirect: "error",
    headers: { "X-Subscription-Token": "test-key" },
  });
  expect(JSON.parse(String(init.body))).toMatchObject({
    q: "SFP+ 24 ports",
    country: "ALL",
    spellcheck: false,
  });
});
it("does not contact the provider without a key or budget", async () => {
  const fetcher = vi.fn(),
    spend = vi.fn(() => false);
  expect(
    await createWebDiscovery({ key: "", spend, fetcher })("router"),
  ).toEqual({ kind: "disabled" });
  expect(spend).not.toHaveBeenCalled();
  expect(
    await createWebDiscovery({ key: "test", spend, fetcher })("router"),
  ).toEqual({ kind: "limit" });
  expect(fetcher).not.toHaveBeenCalled();
});
it("keeps no results distinct from invalid data, throttling and outages", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ web: { results: [] } }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockRejectedValueOnce(new Error("private"));
  const search = createWebDiscovery({
    key: "test",
    spend: () => true,
    fetcher,
  });
  for (const kind of ["empty", "unavailable", "limit", "unavailable"])
    expect(await search("lamp")).toEqual({ kind });
});
