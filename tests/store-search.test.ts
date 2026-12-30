import { expect, it, vi } from "vitest";
import { createStoreSearch } from "../server/store-search";
import { storeCategory, matchingStoreLinks } from "../shared/store-search";

const row = {
  title: "100W USB-C Cable",
  handle: "cable",
  available: true,
  price_min: "12.00",
  price_max: "18.50",
  image: "https://cdn.shopify.com/s/files/1/cable.jpg",
  url: "https://other.example/abc",
};
function response(products: unknown[], currency = "USD") {
  return Response.json(
    { resources: { results: { products } } },
    { headers: { "set-cookie": `cart_currency=${currency}; path=/` } },
  );
}
it("shares concurrent lookups, fixes the origin and skips malformed records and accessories", async () => {
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    expect(init.redirect).toBe("error");
    if (new URL(url).hostname !== "www.baseus.com")
      return new Response(null, { status: 429 });
    return response([
      null,
      row,
      { ...row, handle: "../bad" },
      { ...row, handle: "clip", title: "Clips for USB-C cable" },
      row,
    ]);
  });
  const search = createStoreSearch(fetcher);
  const [a, b] = await Promise.all([
    search("USB-C cable"),
    search("USB-C cable"),
  ]);
  expect(a).toEqual(b);
  expect(a).toHaveLength(1);
  expect(a[0]).toMatchObject({
    url: "https://www.baseus.com/products/cable",
    store: { available: true, usd: { min: 12, max: 18.5 } },
  });
  expect(await search("USB-C cable")).toEqual(a);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("suppresses unconfirmed currency, non-Shopify images and invalid price ranges", async () => {
  for (const currency of ["THB", "USD"]) {
    const search = createStoreSearch(async () =>
      response(
        [
          {
            ...row,
            title: "Robot Vacuum",
            price_min: currency === "USD" ? "99.00" : "12.00",
            available: false,
            image: "https://other.example/a",
          },
        ],
        currency,
      ),
    );
    const links = await search("robot vacuum");
    expect(links[0]?.store?.available).toBe(false);
    expect(links[0]?.store?.usd).toBeUndefined();
    expect(links[0]?.store?.image).toBeUndefined();
  }
});
it("matches variants literally, including wattage, without sending user text to shops", async () => {
  expect(storeCategory("100W USBC cables")).toBe("USB-C cable");
  expect(storeCategory("https://example.org/robot vacuum")).toBeUndefined();
  const items = await createStoreSearch(async () => response([row]))(
    "USB-C cable",
  );
  expect(matchingStoreLinks(items, "100W USB C cable")).toHaveLength(2);
  expect(matchingStoreLinks(items, "10W USB-C cable")).toHaveLength(0);
});
it("ranks the cheapest available item across the full feed before limiting results", () => {
  const rows = [3, 9, 5, 7, 6, 4, 2, 1].map((min) => ({
    title: "coffee maker",
    host: "fellowproducts.com",
    url: `https://fellowproducts.com/products/p${min}`,
    store: { available: min !== 1, usd: { min, max: min } },
  }));
  expect(
    matchingStoreLinks(rows, "coffee maker", true).map(
      (r) => r.store?.usd?.min,
    ),
  ).toEqual([2, 3, 4, 5, 6, 7]);
});
