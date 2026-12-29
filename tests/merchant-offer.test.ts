import { it, expect, vi } from "vitest";
import { parseBalticOffer, balticProductUrl } from "../server/merchant-offer";
import { fetchPinned } from "../server/product-parse";

vi.hoisted(() => vi.stubEnv("SPEND_BUDGET_PRODUCTS_SEARCHWEB", "10"));
vi.mock("../server/price-cache", () => ({ listCachedInStock: async () => [] }));
vi.mock("../server/product-parse", async (original) => ({
  ...(await original<typeof import("../server/product-parse")>()),
  resolvePublicAddresses: async () => [{ address: "192.0.2.1", family: 4 }],
  fetchPinned: vi.fn(),
}));

const model = "CRS326-24S+2Q+RM";
const url = "https://www.balticnetworks.com/products/mikrotik-crs326";
const offer = {
  "@type": "Offer",
  price: 535,
  priceCurrency: "USD",
  availability: "http://schema.org/InStock",
  url: url + "?variant=123",
  priceValidUntil: "2027-12-28",
};
const product = {
  "@type": "Product",
  sku: model,
  name: `MikroTik ${model} switch`,
  offers: offer,
};
const html = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const parse = (page: string) =>
  parseBalticOffer(page, url, model, Date.parse("2026-12-29"));

it("promotes an exact product page once and leaves blocked results as links during cooldown", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-29"));
  vi.stubEnv("BRAVE_SEARCH_API_KEY", "fixture");
  vi.stubGlobal("fetch", async () =>
    Response.json({ web: { results: [{ title: model, url }] } }),
  );
  try {
    const { searchWeb } = await import("../server/web-discovery");
    vi.mocked(fetchPinned)
      .mockResolvedValueOnce(
        new Response(html(product), {
          headers: { "content-type": "text/html" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 429 }));
    expect(await searchWeb("CRS326")).toMatchObject({ links: [{ url }] });
    expect(fetchPinned).not.toHaveBeenCalled();
    expect(await searchWeb(model)).toMatchObject({
      links: [],
      offers: [{ price: 535, url: offer.url }],
    });
    for (const offset of [4000, 9000]) {
      vi.setSystemTime(Date.parse("2026-12-29") + offset);
      expect(await searchWeb(model)).toMatchObject({
        links: [{ url }],
        offers: [],
      });
    }
    expect(fetchPinned).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
it("checks an exact merchant SKU and rejects stale, conflicting or ambiguous evidence", () => {
  expect(parse(html(product))).toMatchObject({
    price: 535,
    currency: "USD",
    stockStatus: "in_stock",
    url: offer.url,
  });
  for (const override of [
    { availability: "OutOfStock" },
    { priceValidUntil: "2026-12-28" },
    { priceCurrency: "CAD" },
    { price: 0 },
    { url: url + "-other" },
  ])
    expect(
      parse(html({ ...product, offers: { ...offer, ...override } })),
    ).toBeNull();
  for (const override of [
    { name: "MikroTik CRS326-24G-2S+RM" },
    { sku: model + "2" },
    { offers: [offer] },
  ])
    expect(parse(html({ ...product, ...override }))).toBeNull();
  expect(parse(html(product) + html(product))).toBeNull();
});
it("only checks canonical merchant product paths", () => {
  expect(balticProductUrl(url)).toBe(true);
  for (const bad of [
    url + "?next=abc",
    url.replace(".com", ".com.bad.org"),
    url.replace("products", "account"),
    url.replace("https", "http"),
  ])
    expect(balticProductUrl(bad)).toBe(false);
});
