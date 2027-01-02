import { beforeEach, expect, it, vi } from "vitest";
vi.mock("../lib/price-source", () => ({ resolvePrice: vi.fn() }));
vi.mock("../server/db", () => ({ getDb: async () => null }));
vi.mock("../server/store-search", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../server/store-search")>();
  return {
    ...actual,
    searchStores: vi.fn(async () => []),
    searchStoreSource: vi.fn(async () => []),
  };
});
import { getPrice } from "../server/prices";
import {
  clearPriceCacheForTests,
  getCachedPrice,
  setCachedPrice,
} from "../server/price-cache";
import { clearHistoryForTests } from "../server/price-history";
import {
  searchStores,
  searchStoreSource,
} from "../server/store-search";

const model = "retail-jlab-headphones-987654321";
const seller = "retail-jlab";
const url = "https://www.jlab.com/products/wireless";

beforeEach(() => {
  clearPriceCacheForTests();
  clearHistoryForTests();
  vi.mocked(searchStores).mockReset();
  vi.mocked(searchStores).mockResolvedValue([]);
  vi.mocked(searchStoreSource).mockReset();
  vi.mocked(searchStoreSource).mockResolvedValue([]);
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
    expect(result.snapshot).toEqual(original);
    expect(await getCachedPrice(seller, model)).toEqual(original);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("tracks and refreshes an exact variant without using the parent feed quote", async () => {
  const variantId = "555000111222333";
  const variantModel = `${model}-v${variantId}`;
  const variantUrl = `${url}?variant=${variantId}`;
  await setCachedPrice(seller, variantModel, {
    price: 30,
    currency: "USD",
    stockStatus: "in_stock",
    url: variantUrl,
    fetchedAt: Date.now() - 3_600_000,
  });
  const fetcher = vi.fn(async (target: string) => {
    expect(target).toBe(`${url}.js`);
    return Response.json(
      {
        id: 987654321,
        title: "Wireless Headphones",
        handle: "wireless",
        available: true,
        price_min: 1999,
        price_max: 2499,
        variants: [
          {
            id: Number(variantId),
            title: "Black",
            available: false,
            price: 1999,
          },
        ],
      },
      { headers: { "Set-Cookie": "cart_currency=USD; path=/" } },
    );
  });
  vi.stubGlobal("fetch", fetcher);
  try {
    const result = await getPrice(seller, variantModel);
    expect(result.snapshot).toMatchObject({
      price: 19.99,
      currency: "USD",
      stockStatus: "out_of_stock",
      url: variantUrl,
    });
    expect(result.history.at(-1)).toMatchObject({
      price: 19.99,
      stockStatus: "out_of_stock",
    });
    expect((await getPrice(seller, model)).history.at(-1)?.price).not.toBe(19.99);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("never fetches a variant page when the cached URL names another variant", async () => {
  const variantModel = `${model}-v555000111222333`;
  await setCachedPrice(seller, variantModel, {
    price: 24,
    currency: "USD",
    stockStatus: "in_stock",
    url: `${url}?variant=666000111222333`,
    fetchedAt: Date.now() - 3_600_000,
  });
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  try {
    const result = await getPrice(seller, variantModel);
    expect(result.snapshot?.price).toBe(24);
    expect(fetcher).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("does not lose a URL hint when another refresh is already in flight", async () => {
  const started = Promise.withResolvers<void>();
  const gate = Promise.withResolvers<never[]>();
  vi.mocked(searchStoreSource).mockImplementationOnce(async () => {
    started.resolve();
    return gate.promise;
  });
  const fetcher = vi.fn(async () =>
    Response.json(
      {
        id: 987654321,
        title: "Wireless Headphones",
        handle: "wireless",
        available: true,
        price_min: 2400,
        price_max: 2400,
      },
      { headers: { "Set-Cookie": "cart_currency=USD; path=/" } },
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  try {
    const first = getPrice(seller, model);
    await started.promise;
    const second = getPrice(seller, model, url);
    expect((await second).snapshot).toMatchObject({
      price: 24,
      stockStatus: "in_stock",
      url,
    });
    gate.resolve([]);
    await first;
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
    expect(result.snapshot?.price).toBe(24);
    expect(fetcher).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
