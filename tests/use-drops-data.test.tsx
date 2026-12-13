// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  products: [] as any[],
  localDrops: [] as any[],
  globalDrops: [] as any[],
  share: "copied" as "copied" | "failed" | "dismissed",
  topDrops: vi.fn(),
  getWatchlist: vi.fn(),
  computeLocalDrops: vi.fn(),
  computeLocalDropGroups: vi.fn(),
  groupDropsByProduct: vi.fn(),
  buildDropShareText: vi.fn(),
  shareText: vi.fn(),
  routerPush: vi.fn(),
}));

vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
vi.mock("expo-haptics", () => ({
  impactAsync: vi.fn(),
  ImpactFeedbackStyle: { Light: "light" },
}));
vi.mock("expo-router", async () => {
  const React = await import("react");
  return {
    useFocusEffect: (callback: () => void) => {
      React.useEffect(() => {
        callback();
      }, [callback]);
    },
    useRouter: () => ({ push: state.routerPush }),
  };
});
vi.mock("@/lib/trpc", () => ({
  createTRPCClient: () => ({
    prices: { topDrops: { query: state.topDrops } },
  }),
}));
vi.mock("@/lib/storage", () => ({ getWatchlist: state.getWatchlist }));
vi.mock("@/lib/price-leaderboard", () => ({
  computeLocalDrops: state.computeLocalDrops,
  computeLocalDropGroups: state.computeLocalDropGroups,
  groupDropsByProduct: state.groupDropsByProduct,
  buildDropShareText: state.buildDropShareText,
}));
vi.mock("@/lib/share-text", () => ({ shareText: state.shareText }));

let useDropsData: any;

function drop(productId: string): any {
  return { productId, productName: productId };
}

function groupsOf(drops: any[]): any[] {
  const grouped = new Map<string, any>();
  for (const d of drops) {
    const existing = grouped.get(d.productId);
    if (existing) {
      existing.drops.push(d);
      existing.distributorCount += 1;
    } else {
      grouped.set(d.productId, {
        productId: d.productId,
        productName: d.productName ?? d.productId,
        modelNumber: "",
        best: d,
        distributorCount: 1,
        drops: [d],
      });
    }
  }
  return [...grouped.values()];
}

function setup(overrides: Record<string, unknown> = {}) {
  const setTab = vi.fn();
  const showToast = vi.fn();
  const props = {
    window: "24h",
    sortBy: "pct",
    tab: "your",
    setTab,
    isAuthenticated: true,
    displayCurrency: "USD",
    showToast,
    ...overrides,
  };
  const hook = renderHook(() => useDropsData(props));
  return { ...hook, setTab, showToast };
}

beforeEach(async () => {
  vi.resetModules();
  state.products = [{ id: "p1" }];
  state.localDrops = [drop("p1")];
  state.globalDrops = [drop("p2")];
  state.share = "copied";
  state.topDrops.mockReset().mockImplementation(async () => state.globalDrops);
  state.getWatchlist.mockReset().mockImplementation(async () => state.products);
  state.computeLocalDrops
    .mockReset()
    .mockImplementation(() => state.localDrops);
  state.computeLocalDropGroups
    .mockReset()
    .mockImplementation(() => groupsOf(state.localDrops));
  state.groupDropsByProduct
    .mockReset()
    .mockImplementation((drops: any[]) => groupsOf(drops));
  state.buildDropShareText.mockReset().mockReturnValue("drops share");
  state.shareText.mockReset().mockImplementation(async () => state.share);
  state.routerPush.mockReset();
  useDropsData = (await import("../hooks/use-drops-data")).useDropsData;
});

afterEach(cleanup);

describe("useDropsData", () => {
  it("loads the watchlist and shows local drops", async () => {
    const { result } = setup();

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(state.getWatchlist).toHaveBeenCalledTimes(1);
    expect(state.computeLocalDrops).toHaveBeenCalledWith(
      state.products,
      "24h",
      "USD",
      "pct",
      20,
    );
    expect(result.current.visibleDrops).toEqual(state.localDrops);
    expect(result.current.visibleGroups).toEqual(groupsOf(state.localDrops));
  });

  it("loads global drops for a signed-in user", async () => {
    const { result } = setup({ tab: "global" });

    await waitFor(() =>
      expect(result.current.visibleDrops).toEqual(state.globalDrops),
    );
    expect(result.current.visibleGroups).toEqual(groupsOf(state.globalDrops));
    expect(state.topDrops).toHaveBeenCalledWith({
      window: "24h",
      limit: 20,
      sortBy: "pct",
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  it("does not query global drops while signed out", async () => {
    state.globalDrops = [];
    const { result } = setup({ tab: "global", isAuthenticated: false });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(state.topDrops).not.toHaveBeenCalled();
    expect(result.current.visibleDrops).toEqual([]);
  });

  it("reuses the global cache within its TTL", async () => {
    const first = setup({ tab: "global" });
    await waitFor(() =>
      expect(first.result.current.visibleDrops).toEqual(state.globalDrops),
    );
    first.unmount();

    const second = setup({ tab: "global" });
    await waitFor(() =>
      expect(second.result.current.visibleDrops).toEqual(state.globalDrops),
    );

    expect(state.topDrops).toHaveBeenCalledTimes(1);
  });

  it("falls back to the user tab and warns once on failure", async () => {
    state.topDrops.mockRejectedValueOnce(new Error("offline"));
    const { result, setTab, showToast } = setup({ tab: "global" });

    await waitFor(() => expect(setTab).toHaveBeenCalledWith("your"));
    expect(showToast).toHaveBeenCalledWith(
      "Couldn't load global drops — showing yours",
      "error",
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  it("gates the global tab on authentication", () => {
    const signedOut = setup({ isAuthenticated: false });
    act(() => signedOut.result.current.selectTab("global"));
    expect(signedOut.setTab).not.toHaveBeenCalled();

    const signedIn = setup({ isAuthenticated: true });
    act(() => signedIn.result.current.selectTab("global"));
    expect(signedIn.setTab).toHaveBeenCalledWith("global");
  });

  it("routes watched products to detail and the rest to search", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.handleRowPress(drop("p1")));
    expect(state.routerPush).toHaveBeenCalledWith("/product/p1");

    act(() => result.current.handleRowPress(drop("p2")));
    expect(state.routerPush).toHaveBeenCalledWith("/search");
  });

  it("shares visible drops and reports the outcome", async () => {
    const { result, showToast } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.handleShare();
    });

    expect(state.buildDropShareText).toHaveBeenCalledWith(
      state.localDrops,
      "24h",
      "pct",
    );
    expect(state.shareText).toHaveBeenCalledWith("drops share", "Price Drops");
    expect(showToast).toHaveBeenCalledWith("Drops copied to your clipboard");
  });

  it("reports empty and unsupported shares", async () => {
    state.localDrops = [];
    const empty = setup();
    await waitFor(() => expect(empty.result.current.loading).toBe(false));
    await act(async () => {
      await empty.result.current.handleShare();
    });
    expect(empty.showToast).toHaveBeenCalledWith(
      "Nothing to share yet",
      "info",
    );
    expect(state.shareText).not.toHaveBeenCalled();

    state.localDrops = [drop("p1")];
    state.share = "failed";
    const failed = setup();
    await waitFor(() => expect(failed.result.current.loading).toBe(false));
    await act(async () => {
      await failed.result.current.handleShare();
    });
    expect(failed.showToast).toHaveBeenCalledWith(
      "Sharing isn't supported in this browser",
      "error",
    );
  });
});
