import { expect, it, vi } from "vitest";
import { recentOffers } from "../server/web-discovery";
import { PRODUCT_CATALOG } from "../shared/src/catalog";

vi.mock("../server/price-cache", () => ({
  listCachedInStock: async (now: number) =>
    [
      "store.winncom.com",
      "shop.winncom.com",
      "store.winncom.com.example.org",
    ].map((host) => ({
      distributorId: "winncom-us",
      modelNumber: PRODUCT_CATALOG[0].modelNumber,
      price: 199,
      currency: "USD",
      fetchedAt: now,
      url: `https://${host}/product`,
    })),
}));
it("keeps only the verified Winncom storefront alias in cached offers", async () => {
  expect(
    (await recentOffers(PRODUCT_CATALOG[0])).map((row) => row.url),
  ).toEqual(["https://store.winncom.com/product"]);
});
