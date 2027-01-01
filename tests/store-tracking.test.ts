import { expect, it, vi } from "vitest";
vi.mock("../lib/price-source", () => ({ resolvePrice: vi.fn() }));
vi.mock("../server/db", () => ({ getDb: async () => null }));
import { getPrice } from "../server/prices";
import { buildEvents } from "../server/notifications/build-events";
import { discoverListings } from "../lib/listing-discovery";
import { getDistributorById } from "../shared/src/distributors";

const modelNumber = "retail-jlab-headphones-987654321";
const seller = "retail-jlab";
const target = { modelNumber, productId: modelNumber };
it("refreshes only the saved seller and product, persists history and rejects a sibling id", async () => {
  const fetcher = vi.fn(async () =>
    Response.json(
      {
        resources: {
          results: {
            products: [
              {
                title: "Wireless Headphones",
                id: 987654321,
                handle: "wireless",
                price_min: "24.00",
                price_max: "24.00",
                available: true,
              },
            ],
          },
        },
      },
      { headers: { "Set-Cookie": "cart_currency=USD; path=/" } },
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  try {
    const result = await getPrice(seller, modelNumber);
    expect(result.snapshot).toMatchObject({
      price: 24,
      stockStatus: "in_stock",
      url: "https://www.jlab.com/products/wireless",
    });
    expect(result.history[0]?.price).toBe(24);
    expect((await getPrice(seller, modelNumber + "1")).snapshot).toBeNull();
    expect((await getPrice("retail-baseus", modelNumber)).snapshot).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
it("avoids unrelated catalog discovery for retail items", async () => {
  const fetchPrice = vi.fn(async () => null);
  await discoverListings(modelNumber, { fetchPrice });
  expect(fetchPrice).not.toHaveBeenCalled();
  expect(getDistributorById(seller)?.website).toBe("https://www.jlab.com");
});
it("uses fresh supported-currency retailer quotes for unscoped price and stock alerts", async () => {
  const now = Date.now();
  const variantTarget = {
    modelNumber: `${modelNumber}-v555000111222333`,
    productId: `${modelNumber}-v555000111222333`,
  };
  const config = {
    alerts: [
      { ...target, id: "a", targetPrice: 30, currency: "USD" },
      { ...variantTarget, id: "c", targetPrice: 30, currency: "USD" },
    ],
    stockWatches: [
      { ...target, id: "b", distributorId: "*" },
      { ...variantTarget, id: "d", distributorId: "*" },
    ],
    dateReminders: [],
  };
  for (const [currency, fetchedAt, count] of [
    ["USD", now, 4],
    ["EUR", now, 4],
    ["XYZ", now, 0],
    ["USD", now - 3600000, 0],
  ] as const) {
    const events = await buildEvents(
      config,
      now,
      async (id) =>
        id === seller
          ? {
              currency,
              fetchedAt,
              stockStatus: "in_stock",
              url: "https://www.jlab.com/products/wireless",
              price: 24,
            }
          : null,
      async () => [],
    );
    expect(events).toHaveLength(count);
  }
});
