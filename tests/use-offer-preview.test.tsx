// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useOfferPreview } from "../hooks/use-offer-preview";
import { PRODUCT_CATALOG } from "@shared/catalog";
import { discoverListings } from "../lib/listing-discovery";

vi.mock("../lib/listing-discovery", () => ({ discoverListings: vi.fn() }));
vi.mock("../lib/server-prices", () => ({ fetchServerPrice: vi.fn() }));
vi.mock("../constants/oauth", () => ({ isServerConfigured: () => true }));

const product = {
  ...PRODUCT_CATALOG[0],
  listings: [],
  addedAt: "",
  isWatched: false,
};
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

it("discards in-flight cache responses after a failed discovery", async () => {
  const offer = {
    productId: product.id,
    modelNumber: product.modelNumber,
    category: product.category,
    distributorId: "a",
    price: 55,
    currency: "USD",
    stockStatus: "in_stock" as const,
    url: "https://example.org",
    fetchedAt: Date.now(),
  };
  let finish!: (rows: (typeof offer)[]) => void;
  const load = vi.fn(async (): Promise<(typeof offer)[]> => []);
  vi.mocked(discoverListings).mockRejectedValue(new Error("offline"));
  const { result } = renderHook(() => useOfferPreview(product.id, load));
  await act(async () => {});
  load.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  await act(async () => {
    await expect(result.current.find(product)).rejects.toThrow("offline");
  });
  await act(async () => {
    finish([offer]);
  });
  expect(result.current.listings).toEqual([]);
});

it("cancels retries on Expo blur without unmounting and starts clean on focus", async () => {
  vi.useFakeTimers();
  const load = vi.fn(async () => []);
  vi.mocked(discoverListings).mockResolvedValue([]);
  const { result, rerender } = renderHook(
    (focused: boolean) =>
      useOfferPreview(focused ? product.id : undefined, load),
    { initialProps: true },
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  await act(async () => {
    void result.current.find(product);
    await vi.advanceTimersByTimeAsync(10);
  });
  expect(result.current.phase).toBe("finding");
  rerender(false);
  load.mockClear();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(15000);
  });
  expect(load).not.toHaveBeenCalled();
  rerender(true);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(result.current.phase).toBe("ready");
  expect(load).toHaveBeenCalledTimes(1);
});

it("keeps fresh results from all sources and rejects other products before merging", async () => {
  const row = {
    productId: product.id,
    distributorId: "a",
    price: 55,
    currency: "USD",
    stockStatus: "in_stock" as const,
    url: "https://example.org",
    lastChecked: new Date().toISOString(),
    priceHistory: [],
  };
  const seeds = [row, { ...row, productId: "other", distributorId: "b" }];
  vi.mocked(discoverListings).mockResolvedValue([
    { ...row, distributorId: "b", price: 60 },
  ]);
  const { result } = renderHook(() =>
    useOfferPreview(product.id, undefined, seeds),
  );
  await act(async () => {
    await result.current.find(product);
  });
  const write = vi.fn();
  await act(async () => {
    await result.current.save(product, write, vi.fn());
  });
  expect(write).toHaveBeenCalledWith(
    expect.objectContaining({
      listings: [row, { ...row, distributorId: "b", price: 60 }],
    }),
  );
});
