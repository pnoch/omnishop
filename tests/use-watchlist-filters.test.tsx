// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updateSettings: vi.fn(),
  filterWatchlist: vi.fn(),
  countTagMatches: vi.fn(),
  groupWatchlist: vi.fn(),
  sortWatchlist: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({
  updateSettings: mocks.updateSettings,
}));
vi.mock("@/lib/acquired", () => ({
  isAcquired: (product: any) => product.acquired === true,
}));
vi.mock("@/lib/watchlist-org", () => ({
  filterWatchlist: mocks.filterWatchlist,
  countTagMatches: mocks.countTagMatches,
  groupWatchlist: mocks.groupWatchlist,
  sortWatchlist: mocks.sortWatchlist,
}));
vi.mock("@shared/log", () => ({
  log: { error: vi.fn() },
}));

import { useWatchlistFilters } from "../hooks/use-watchlist-filters";

const settings = {
  watchlistSort: "best_price",
  watchlistGroup: "tag",
  watchlistInStockOnly: true,
  watchlistPriceRange: [10, 100],
} as any;

const products = [
  { id: "p1", name: "One" },
  { id: "p2", name: "Two", acquired: true },
  { id: "p3", name: "Three" },
] as any[];

const tagDefinitions = {
  t1: { id: "t1", name: "Tag 1", color: "#000" },
  t2: { id: "t2", name: "Tag 2", color: "#111" },
} as any;

function setup(overrides: Record<string, unknown> = {}) {
  const props = {
    settings,
    settingsLoading: false,
    watchlist: products,
    displayCurrency: "USD",
    tagDefinitions,
    ...overrides,
  };
  return renderHook(() => useWatchlistFilters(props as any));
}

async function loaded(overrides: Record<string, unknown> = {}) {
  const hook = setup(overrides);
  await waitFor(() => expect(hook.result.current.sortMode).toBe("best_price"));
  return hook;
}

beforeEach(() => {
  mocks.updateSettings.mockReset().mockResolvedValue(undefined);
  mocks.filterWatchlist
    .mockReset()
    .mockImplementation((items: any[]) => items);
  mocks.countTagMatches.mockReset().mockReturnValue({ t1: 2 });
  mocks.sortWatchlist
    .mockReset()
    .mockImplementation((items: any[]) => items);
  mocks.groupWatchlist
    .mockReset()
    .mockImplementation((items: any[], group: string) => [
      { title: `group:${group}`, data: items },
    ]);
});

afterEach(cleanup);

describe("useWatchlistFilters", () => {
  it("hydrates sort, group and filters from settings", async () => {
    const { result } = await loaded();

    expect(result.current.sortMode).toBe("best_price");
    expect(result.current.groupMode).toBe("tag");
    expect(result.current.inStockOnly).toBe(true);
    expect(result.current.priceRange).toEqual([10, 100]);
    expect(result.current.priceMinInput).toBe("10");
    expect(result.current.priceMaxInput).toBe("100");
    expect(result.current.showAcquired).toBe(false);

    expect(mocks.updateSettings).toHaveBeenCalledWith({
      watchlistInStockOnly: true,
      watchlistPriceRange: [10, 100],
    });
  });

  it("waits for settings before hydrating or persisting", () => {
    const { result } = setup({ settingsLoading: true });

    expect(result.current.sortMode).toBe("recent");
    expect(result.current.groupMode).toBe("off");
    expect(result.current.inStockOnly).toBe(false);
    expect(result.current.priceRange).toBeUndefined();
    expect(mocks.updateSettings).not.toHaveBeenCalled();
  });

  it("updates the price range live and latches invalid input", async () => {
    const { result } = await loaded();

    act(() => result.current.setPriceMinInput("20"));
    await waitFor(() =>
      expect(result.current.priceRange).toEqual([20, 100]),
    );

    act(() => result.current.setPriceMaxInput("50"));
    await waitFor(() => expect(result.current.priceRange).toEqual([20, 50]));

    act(() => result.current.setPriceMinInput("100"));
    expect(result.current.priceRange).toEqual([20, 50]);

    act(() => result.current.setPriceMinInput(""));
    await waitFor(() => expect(result.current.priceRange).toEqual([0, 50]));

    act(() => {
      result.current.setPriceMinInput("");
      result.current.setPriceMaxInput("");
    });
    await waitFor(() => expect(result.current.priceRange).toBeUndefined());
  });

  it("persists in-stock and price-range changes", async () => {
    const { result } = await loaded();

    act(() => result.current.setInStockOnly(false));
    await waitFor(() =>
      expect(mocks.updateSettings).toHaveBeenLastCalledWith({
        watchlistInStockOnly: false,
        watchlistPriceRange: [10, 100],
      }),
    );
  });

  it("counts each active filter dimension once", async () => {
    const { result } = await loaded();

    expect(result.current.activeFilterCount).toBe(2);

    act(() => result.current.toggleTagFilter("t1"));
    act(() => result.current.setQuery("router"));
    act(() => result.current.setStatusFilter("in_stock"));
    act(() => result.current.setRegionFilter("Europe"));
    act(() => result.current.setShowAcquired(true));

    expect(result.current.activeFilterCount).toBe(7);
    expect(result.current.filtersExpanded).toBe(true);
  });

  it("drops unknown selected tags and toggles real ones", async () => {
    const { result } = await loaded();

    act(() => result.current.setSelectedTagIds(["t1", "missing"]));
    expect(result.current.validSelectedTagIds).toEqual(["t1"]);

    act(() => result.current.toggleTagFilter("t2"));
    expect(result.current.selectedTagIds).toEqual(["t1", "missing", "t2"]);
    expect(result.current.validSelectedTagIds).toEqual(["t1", "t2"]);

    act(() => result.current.toggleTagFilter("t1"));
    expect(result.current.selectedTagIds).toEqual(["missing", "t2"]);
    expect(result.current.validSelectedTagIds).toEqual(["t2"]);
  });

  it("filters acquired products unless they are shown", async () => {
    const { result } = await loaded();

    expect(result.current.filteredWatchlist.map((p) => p.id)).toEqual([
      "p1",
      "p3",
    ]);
    expect(mocks.filterWatchlist).toHaveBeenCalledWith(
      products,
      expect.objectContaining({
        region: "all",
        status: "all",
        query: "",
        inStockOnly: true,
        priceRange: [10, 100],
        displayCurrency: "USD",
      }),
    );

    act(() => result.current.setShowAcquired(true));
    expect(result.current.filteredWatchlist.map((p) => p.id)).toEqual([
      "p1",
      "p2",
      "p3",
    ]);
  });

  it("sorts and groups the filtered list and exposes tag counts", async () => {
    const { result } = await loaded();

    expect(result.current.tagCounts).toEqual({ t1: 2 });
    expect(result.current.sections).toEqual([
      {
        title: "group:tag",
        data: [
          { id: "p1", name: "One" },
          { id: "p3", name: "Three" },
        ],
      },
    ]);
    expect(mocks.sortWatchlist).toHaveBeenCalledWith(
      [
        { id: "p1", name: "One" },
        { id: "p3", name: "Three" },
      ],
      "best_price",
      "USD",
    );
    expect(mocks.groupWatchlist).toHaveBeenCalledWith(
      [
        { id: "p1", name: "One" },
        { id: "p3", name: "Three" },
      ],
      "tag",
      tagDefinitions,
    );
  });

  it("clears every filter and reveals acquired products", async () => {
    const { result } = await loaded();
    act(() => {
      result.current.setQuery("router");
      result.current.setStatusFilter("in_stock");
      result.current.setRegionFilter("Europe");
      result.current.setInStockOnly(false);
      result.current.setPriceMinInput("20");
      result.current.setSelectedTagIds(["t1"]);
      result.current.setShowAcquired(false);
    });

    act(() => result.current.clearAllFilters());

    expect(result.current.query).toBe("");
    expect(result.current.statusFilter).toBe("all");
    expect(result.current.regionFilter).toBe("all");
    expect(result.current.inStockOnly).toBe(false);
    expect(result.current.priceRange).toBeUndefined();
    expect(result.current.priceMinInput).toBe("");
    expect(result.current.priceMaxInput).toBe("");
    expect(result.current.selectedTagIds).toEqual([]);
    expect(result.current.showAcquired).toBe(true);
  });

  it("persists view preferences through the serialized settings writer", async () => {
    const { result } = await loaded();

    await act(async () => {
      await result.current.persistViewPrefs("az", "off");
    });

    expect(mocks.updateSettings).toHaveBeenCalledWith({
      watchlistSort: "az",
      watchlistGroup: "off",
    });
  });

  it("keeps the sort and group refs in sync", async () => {
    const { result } = await loaded();

    act(() => result.current.setSortMode("az"));
    act(() => result.current.setGroupMode("status"));

    expect(result.current.sortModeRef.current).toBe("az");
    expect(result.current.groupModeRef.current).toBe("status");
  });
});
