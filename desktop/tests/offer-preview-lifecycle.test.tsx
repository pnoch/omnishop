import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PRODUCT_CATALOG } from "@shared/catalog";
import { PRICE_SNAPSHOT_TTL_MS } from "../../shared/const";
import { useProductDetailData } from "../src/hooks/use-product-detail-data";
import type { DiscoverOptions } from "../../lib/listing-discovery";

const { save, cached, discover } = vi.hoisted(() => ({
  save: vi.fn(),
  cached: vi.fn(),
  discover: vi.fn(),
}));
vi.mock("../src/storage", () => ({
  storage: {
    getWatchlist: async () => [],
    getSettings: async () => ({}),
    getAlerts: async () => [],
    getStockWatches: async () => [],
    addToWatchlist: save,
  },
}));
vi.mock("../src/lib/api-base", () => ({
  getApiBaseUrl: () => "https://example.org",
}));
vi.mock("../src/lib/trpc", () => ({
  createTRPCClient: () => ({
    products: { cachedOffers: { query: cached } },
    insights: { get: { query: async () => null } },
  }),
}));
vi.mock("../../lib/listing-discovery", () => ({ discoverListings: discover }));
vi.mock("../src/lib/tauri", () => ({ isTauri: () => false }));

const [a, b] = PRODUCT_CATALOG;
const toast = vi.fn();
const offer = {
  productId: a.id,
  distributorId: "linitx-uk",
  price: 100,
  currency: "GBP",
  stockStatus: "in_stock",
  url: "https://linitx.com/a",
};
beforeEach(() => {
  vi.useFakeTimers();
  cached.mockResolvedValue([]);
  discover.mockImplementation(() => new Promise(() => {}));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});
async function open() {
  const view = renderHook(
    (id: string) => useProductDetailData({ id, showToast: toast }),
    { initialProps: a.id },
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(view.result.current.product?.id).toBe(a.id);
  return view;
}
it("ignores A's late discovery after navigating directly to B", async () => {
  const { result, rerender } = await open();
  act(() => {
    void result.current.handleFindPrices();
  });
  const options: DiscoverOptions = discover.mock.calls[0][1];
  await act(async () => {
    rerender(b.id);
  });
  await act(async () => {
    await options.onResult?.(
      offer.distributorId,
      {
        ...offer,
        stockStatus: "in_stock",
        lastChecked: new Date().toISOString(),
        priceHistory: [],
      },
      false,
    );
  });
  expect(result.current.product?.id).toBe(b.id);
  expect(result.current.product?.listings).toEqual([]);
  expect(result.current.findingPrices).toBe(false);
});
it("blocks saving a partial discovery", async () => {
  const { result } = await open();
  act(() => {
    void result.current.handleFindPrices();
  });
  act(() => {
    void result.current.handleAddToWatchlist();
  });
  expect(save).not.toHaveBeenCalled();
});
it("does not reopen A or toast on B after A's save completes", async () => {
  let finish!: () => void;
  save.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  const { result, rerender } = await open();
  act(() => {
    void result.current.handleAddToWatchlist();
  });
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: a.id }));
  await act(async () => {
    rerender(b.id);
  });
  await act(async () => {
    finish();
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(result.current.product?.id).toBe(b.id);
  expect(toast).not.toHaveBeenCalled();
});
it("stops polling and notifications after unmount", async () => {
  const { result, unmount } = await open();
  await act(async () => {
    void result.current.handleFindPrices();
  });
  unmount();
  cached.mockClear();
  await vi.advanceTimersByTimeAsync(45000);
  expect(cached).not.toHaveBeenCalled();
  expect(toast).not.toHaveBeenCalled();
});
it("expires an offer while the preview stays open", async () => {
  cached.mockResolvedValue([
    { ...offer, fetchedAt: Date.now() - PRICE_SNAPSHOT_TTL_MS + 100 },
  ]);
  const { result } = await open();
  expect(result.current.product?.listings).toHaveLength(1);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  expect(result.current.product?.listings).toEqual([]);
});
it("checks freshness again when saving before a suspended timer runs", async () => {
  cached.mockResolvedValue([{ ...offer, fetchedAt: Date.now() }]);
  const { result } = await open();
  expect(result.current.product?.listings).toHaveLength(1);
  vi.setSystemTime(Date.now() + PRICE_SNAPSHOT_TTL_MS);
  await act(async () => {
    void result.current.handleAddToWatchlist();
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ listings: [] }));
});
