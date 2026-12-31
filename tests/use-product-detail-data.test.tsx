// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  configured: true,
  watches: [] as any[],
  alerts: [] as any[],
  insight: { insight: "Usually restocks in 3 weeks" } as any,
  image: { thumbnailUrl: "thumb-url", imageUrl: "full-url" } as any,
  available: [] as any[],
  alternatives: [] as any[],
  failInsight: false,
  failImage: false,
  failAlternatives: false,
}));

const mocks = vi.hoisted(() => ({
  getStockWatches: vi.fn(),
  getAlerts: vi.fn(),
  getWatchlist: vi.fn(),
  fetchInsight: vi.fn(),
  fetchImage: vi.fn(),
  pickImageSources: vi.fn(),
  pickAlternatives: vi.fn(),
  localAlternatives: vi.fn(),
  fetchAvailable: vi.fn(),
}));

vi.mock("@/constants/oauth", () => ({
  isServerConfigured: () => state.configured,
}));
vi.mock("@/lib/storage", () => ({
  getStockWatches: mocks.getStockWatches,
  getAlerts: mocks.getAlerts,
  getWatchlist: mocks.getWatchlist,
}));
vi.mock("@/lib/server-insights", () => ({
  fetchPriceInsight: mocks.fetchInsight,
}));
vi.mock("@/lib/server-images", () => ({
  fetchProductImage: mocks.fetchImage,
}));
vi.mock("@/lib/product-stock", () => ({
  pickImageSourceUrls: mocks.pickImageSources,
}));
vi.mock("@/lib/alternatives", () => ({
  pickAlternatives: mocks.pickAlternatives,
  localAlternatives: mocks.localAlternatives,
}));
vi.mock("@/lib/server-catalog", () => ({
  fetchAvailable: mocks.fetchAvailable,
}));

import { useProductDetailData } from "../hooks/use-product-detail-data";

const product = {
  id: "p1",
  name: "Product One",
  category: "Switch",
  listings: [],
} as any;

function setup(overrides: Record<string, unknown> = {}) {
  const props = {
    id: "p1",
    product,
    isOutOfStock: false,
    effectiveCurrency: "USD",
    ...overrides,
  };
  const hook = renderHook(() => useProductDetailData(props as any));
  return { ...hook, props };
}

beforeEach(() => {
  state.configured = true;
  state.watches = [
    { productId: "p1", distributorId: "d1" },
    { productId: "p2", distributorId: "d2" },
  ];
  state.alerts = [{ id: "a1", productId: "p1" }];
  state.insight = { insight: "Usually restocks in 3 weeks" };
  state.image = { thumbnailUrl: "thumb-url", imageUrl: "full-url" };
  state.available = [{ id: "avail" }];
  state.alternatives = [{ id: "alt-server" }];
  state.failInsight = false;
  state.failImage = false;
  state.failAlternatives = false;

  mocks.getStockWatches
    .mockReset()
    .mockImplementation(async () => state.watches);
  mocks.getAlerts.mockReset().mockImplementation(async () => state.alerts);
  mocks.getWatchlist.mockReset().mockResolvedValue([product]);
  mocks.fetchInsight.mockReset().mockImplementation(async () => {
    if (state.failInsight) throw new Error("insight down");
    return state.insight;
  });
  mocks.fetchImage.mockReset().mockImplementation(async () => {
    if (state.failImage) throw new Error("image down");
    return state.image;
  });
  mocks.pickImageSources
    .mockReset()
    .mockReturnValue(["https://img.test/a", "https://img.test/b"]);
  mocks.pickAlternatives.mockReset().mockReturnValue(state.alternatives);
  mocks.localAlternatives.mockReset().mockReturnValue([{ id: "alt-local" }]);
  mocks.fetchAvailable.mockReset().mockResolvedValue(state.available);
});

afterEach(cleanup);

describe("useProductDetailData", () => {
  it("loads a retail product photo from its store page without insight", async () => {
    const id = "retail-keychron-wireless-keyboard-4669741170777";
    const { result } = setup({
      id,
      product: {
        ...product,
        id,
        listings: [{ url: "https://www.keychron.com/products/keychron-k8" }],
      },
    });
    await waitFor(() =>
      expect(mocks.fetchImage).toHaveBeenCalledWith(id, {
        sourceUrls: ["https://img.test/a", "https://img.test/b"],
        thumbWidth: 512,
      }),
    );
    expect(mocks.fetchInsight).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.productImage).toBe("thumb-url"));
  });

  it("shows the bundled switch photo offline without invoking image enrichment", async () => {
    const id = "mikrotik-crs804-4ddq-hrm";
    const { result } = setup({ id, product: { ...product, id } });
    await waitFor(() =>
      expect(result.current.productImage).toMatch(/^data:image\/webp/),
    );
    expect(mocks.fetchImage).not.toHaveBeenCalled();
  });
  it("paints local data and then enriches insight and image", async () => {
    const { result } = setup();

    await waitFor(() =>
      expect(result.current.insight).toBe("Usually restocks in 3 weeks"),
    );

    expect(result.current.stockWatches).toEqual({ d1: true });
    expect(result.current.alerts).toEqual(state.alerts);
    expect(result.current.insightLoading).toBe(false);
    expect(result.current.productImage).toBe("thumb-url");
    expect(result.current.productImageFallback).toBe("full-url");
    expect(mocks.fetchImage).toHaveBeenCalledWith("p1", {
      sourceUrls: ["https://img.test/a", "https://img.test/b"],
      thumbWidth: 512,
    });
  });

  it("does not wait for enrichment to show local data", async () => {
    let resolveInsight: (value: any) => void = () => {};
    mocks.fetchInsight.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveInsight = resolve;
        }),
    );
    const { result } = setup();

    await waitFor(() =>
      expect(result.current.stockWatches).toEqual({ d1: true }),
    );
    expect(result.current.insightLoading).toBe(true);

    await act(async () => {
      resolveInsight({ insight: "Later" });
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.insight).toBe("Later"));
  });

  it("clears the loading flag when enrichment fails", async () => {
    state.failInsight = true;
    state.failImage = true;
    const { result } = setup();

    await waitFor(() => expect(result.current.insightLoading).toBe(false));
    expect(result.current.insight).toBeNull();
    expect(result.current.productImage).toBeNull();
    expect(result.current.productImageFallback).toBeNull();
    expect(result.current.stockWatches).toEqual({ d1: true });
  });

  it("loads server alternatives for an out-of-stock product", async () => {
    const { result } = setup({ isOutOfStock: true });

    await waitFor(() =>
      expect(result.current.alternatives).toEqual(state.alternatives),
    );

    expect(mocks.fetchAvailable).toHaveBeenCalledWith({
      category: "Switch",
      currency: "USD",
    });
    expect(mocks.pickAlternatives).toHaveBeenCalledWith({
      product: { id: "p1", category: "Switch" },
      available: state.available,
    });
  });

  it("uses local alternatives when the server is not configured", async () => {
    state.configured = false;
    const { result } = setup({ isOutOfStock: true });

    await waitFor(() =>
      expect(result.current.alternatives).toEqual([{ id: "alt-local" }]),
    );

    expect(mocks.fetchAvailable).not.toHaveBeenCalled();
    expect(mocks.getWatchlist).toHaveBeenCalledTimes(1);
    expect(mocks.localAlternatives).toHaveBeenCalledWith(
      { id: "p1", category: "Switch" },
      [product],
      "USD",
    );
  });

  it("skips alternatives when the product is in stock", async () => {
    const { result } = setup({ isOutOfStock: false });
    await waitFor(() =>
      expect(result.current.stockWatches).toEqual({ d1: true }),
    );

    expect(mocks.fetchAvailable).not.toHaveBeenCalled();
    expect(mocks.localAlternatives).not.toHaveBeenCalled();
    expect(result.current.alternatives).toEqual([]);
  });

  it("clears alternatives on a failed fetch", async () => {
    state.failAlternatives = true;
    mocks.pickAlternatives.mockImplementation(() => {
      throw new Error("alternatives down");
    });
    const { result } = setup({ isOutOfStock: true });

    await waitFor(() =>
      expect(mocks.pickAlternatives).toHaveBeenCalledTimes(1),
    );
    expect(result.current.alternatives).toEqual([]);
  });

  it("reloads both local data and enrichment on demand", async () => {
    const { result } = setup();
    await waitFor(() =>
      expect(result.current.insight).toBe("Usually restocks in 3 weeks"),
    );

    await act(async () => {
      await result.current.loadData();
    });

    expect(mocks.fetchInsight).toHaveBeenCalledTimes(2);
    expect(mocks.fetchImage).toHaveBeenCalledTimes(2);
    expect(mocks.getAlerts).toHaveBeenCalledTimes(2);
  });
});
