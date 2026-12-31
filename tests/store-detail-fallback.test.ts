import { beforeEach, expect, it, vi } from "vitest";
vi.mock("../lib/price-source", () => ({ resolvePrice: vi.fn() }));
vi.mock("../server/db", () => ({ getDb: async () => null }));
vi.mock("../server/store-search", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../server/store-search")>();
  return { ...actual, searchStores: vi.fn(async () => []) };
});
import { getPrice } from "../server/prices";
import {
  clearPriceCacheForTests,
  getCachedPrice,
  setCachedPrice,
} from "../server/price-cache";
import { clearHistoryForTests } from "../server/price-history";

const model = "retail-jlab-headphones-987654321";
const seller = "retail-jlab";
const url = "https://www.jlab.com/products/wireless";

beforeEach(() => {
  clearPriceCacheForTests();
  clearHistoryForTests();
});

it("refreshes a saved product from its page after it leaves the search feed", async () => {
  await setCachedPrice(seller, model, {
    price: 24,
    currency: "USD",
    stockStatus: "in_stock",
    url,
    fetchedAt: Date.now() - 3_600_000,
  });
  const fetcher = vi.fn(async (target: string) => {
    expect(target).toBe(`${url}.js`);
    return Response.json(
      {
        id: 987654321,
        title: "Wireless Headphones",
        handle: "wireless",
        available: false,
        price_min: 2400,
        price_max: 2400,
      },
      { headers: { "Set-Cookie": "cart_currency=USD; path=/" } },
    );
  });
  vi.stubGlobal("fetch", fetcher);
  try {
    const result = await getPrice(seller, model);
    expect(result.snapshot).toMatchObject({
      price: 24,
      currency: "USD",
      stockStatus: "out_of_stock",
      url,
    });
    expect(result.history.at(-1)).toMatchObject({
      price: 24,
      stockStatus: "out_of_stock",
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("uses a supplied retailer URL hint before any cached quote exists", async () => {
  const fetcher = vi.fn(async (target: string) => {
    expect(target).toBe(`${url}.js`);
    return Response.json(
      {
        id: 987654321,
        title: "Wireless Headphones",
        handle: "wireless",
        available: true,
        price_min: 2400,
        price_max: 2400,
      },
      { headers: { "Set-Cookie": "cart_currency=USD; path=/" } },
    );
  });
  vi.stubGlobal("fetch", fetcher);
  try {
    const result = await getPrice(seller, model, url);
    expect(result.snapshot).toMatchObject({
      price: 24,
      currency: "USD",
      stockStatus: "in_stock",
      url,
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("keeps the previous quote when the product-page refresh fails", async () => {
  const original = {
    price: 24,
    currency: "USD",
    stockStatus: "in_stock" as const,
    url,
    fetchedAt: Date.now() - 3_600_000,
  };
  await setCachedPrice(seller, model, original);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 429 })),
  );
  try {
    const result = await getPrice(seller, model);
    expect(result.snapshot).toBeNull();
    expect(await getCachedPrice(seller, model)).toEqual(original);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("does not fetch an unvalidated cached URL for a retail product", async () => {
  await setCachedPrice(seller, model, {
    price: 24,
    currency: "USD",
    stockStatus: "in_stock",
    url: "https://evil.example/products/wireless",
    fetchedAt: Date.now() - 3_600_000,
  });
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  try {
    const result = await getPrice(seller, model);
    expect(result.snapshot).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
