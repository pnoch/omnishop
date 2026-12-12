// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  params: { id: "p1" } as { id?: string; distributor?: string | string[] },
  product: null as any,
  listings: [] as any[],
  loaded: true,
  currency: "USD",
  router: { push: vi.fn(), back: vi.fn() },
}));

const mocks = vi.hoisted(() => ({
  createAlert: vi.fn(),
  showAlert: vi.fn(),
  showToast: vi.fn(),
  shareText: vi.fn(),
  capture: vi.fn(),
  exportCsv: vi.fn(),
}));

vi.mock("react-native", () => {
  class Value {
    constructor(public value: number) {}
    interpolate() {
      return this.value;
    }
  }
  const animation = { start: () => {} };
  return {
    Platform: { OS: "web" },
    View: () => null,
    useWindowDimensions: () => ({ width: 390, height: 844 }),
    Animated: {
      Value,
      timing: () => animation,
      spring: () => animation,
      sequence: () => animation,
    },
  };
});

vi.mock("expo-router", () => ({
  useLocalSearchParams: () => state.params,
  useRouter: () => state.router,
}));

vi.mock("expo-linking", () => ({
  createURL: () => "omnishop://product/p1",
}));

vi.mock("expo-haptics", () => ({
  impactAsync: vi.fn(),
  notificationAsync: vi.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
  NotificationFeedbackType: { Success: "success", Warning: "warning" },
}));

vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

vi.mock("@/hooks/use-live-prices", () => ({
  useLiveProduct: () => ({
    product: state.product,
    listings: state.listings,
    loaded: state.loaded,
    isRefreshingAny: false,
    refresh: vi.fn(),
  }),
}));

vi.mock("@/lib/settings-provider", () => ({
  useSettings: () => ({
    settings: { displayCurrency: state.currency },
  }),
}));

vi.mock("@/components/ui/toast", () => ({
  useToast: () => ({ showToast: mocks.showToast }),
}));

vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({}),
}));

vi.mock("@/lib/alert", () => ({ showAlert: mocks.showAlert }));
vi.mock("@/lib/create-price-alert", () => ({
  createPriceAlert: mocks.createAlert,
}));

vi.mock("@/lib/share-text", () => ({ shareText: mocks.shareText }));
vi.mock("@/lib/share-image", () => ({
  captureAndShareImage: mocks.capture,
}));
vi.mock("@/lib/csv-export", () => ({ exportCsvFile: mocks.exportCsv }));
vi.mock("@/lib/csv", () => ({ priceHistoryToCsv: () => "date,price" }));
vi.mock("@/lib/price-share", () => ({
  buildShareText: () => "Product One share text",
}));

vi.mock("@/lib/currency", () => ({
  convertPrice: (value: number) => value,
}));
vi.mock("@shared/currency", () => ({
  formatPrice: (value: number, currency: string) =>
    `${currency} ${value.toFixed(2)}`,
}));

vi.mock("@shared/catalog", () => ({
  PRODUCT_CATALOG: [{ id: "p1", name: "Product One" }],
}));
vi.mock("@shared/distributors", () => ({
  getDistributorById: (id: string) => ({ id, name: id.toUpperCase() }),
}));
vi.mock("@shared/compare-utils", () => ({
  distributorColor: () => "#123456",
  filterByRange: (history: unknown[]) => history,
}));
vi.mock("@shared/log", () => ({
  log: { error: vi.fn() },
  LOG_ERROR: vi.fn(),
}));

import { useCompareScreen } from "../hooks/use-compare-screen";

function listing(id: string, price: number, overrides: Record<string, unknown> = {}) {
  return {
    distributorId: id,
    price,
    currency: "USD",
    stockStatus: "in_stock",
    url: `https://example.com/${id}`,
    lastChecked: "2026-02-01T00:00:00.000Z",
    priceHistory: [
      { date: "2026-01-01T00:00:00.000Z", price: price + 10 },
      { date: "2026-02-01T00:00:00.000Z", price },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  state.params = { id: "p1" };
  state.product = { id: "p1", name: "Product One", modelNumber: "P1" };
  state.listings = [
    listing("a", 100),
    listing("b", 200),
    listing("c", 300),
    listing("d", 400),
  ];
  state.loaded = true;
  state.currency = "USD";
  mocks.createAlert.mockReset().mockResolvedValue({
    saved: true,
    scheduled: true,
  });
  mocks.showAlert.mockReset();
  mocks.showToast.mockReset();
  mocks.shareText.mockReset().mockResolvedValue("shared");
  mocks.capture.mockReset().mockResolvedValue(false);
  mocks.exportCsv.mockReset().mockResolvedValue(true);
});

afterEach(cleanup);

describe("useCompareScreen", () => {
  it("selects the three cheapest series with history by default", () => {
    const { result } = renderHook(() => useCompareScreen());

    expect([...result.current.selected].sort()).toEqual(["a", "b", "c"]);
    expect(result.current.chartSeries.map((series) => series.label)).toEqual([
      "A",
      "B",
      "C",
    ]);
    expect(result.current.notFound).toBe(false);
  });

  it("uses the distributor deep-link parameter when it is present", () => {
    state.params = { id: "p1", distributor: "d" };
    const { result } = renderHook(() => useCompareScreen());

    expect([...result.current.selected]).toEqual(["d"]);
  });

  it("selects nothing when no series has a usable history", () => {
    state.listings = [listing("a", 100, { priceHistory: [] })];
    const { result } = renderHook(() => useCompareScreen());

    expect(result.current.selected.size).toBe(0);
    expect(result.current.chartSeries).toEqual([]);
  });

  it("toggles series and refuses a sixth", () => {
    state.listings = ["a", "b", "c", "d", "e", "f", "g"].map((id, index) =>
      listing(id, (index + 1) * 100),
    );
    const { result } = renderHook(() => useCompareScreen());

    act(() => result.current.toggleSelect("a"));
    expect([...result.current.selected].sort()).toEqual(["b", "c"]);

    act(() => result.current.toggleSelect("d"));
    act(() => result.current.toggleSelect("e"));
    act(() => result.current.toggleSelect("f"));
    expect(result.current.selected.size).toBe(5);

    act(() => result.current.toggleSelect("g"));
    expect(result.current.selected.size).toBe(5);
    expect(mocks.showToast).toHaveBeenCalledWith(
      "You can compare up to 5 distributors",
      "info",
    );
  });

  it("changes range and sort, ordering by converted price", () => {
    const { result } = renderHook(() => useCompareScreen());

    act(() => result.current.setRange("1Y"));
    act(() => result.current.setSortByMode("price"));

    expect(result.current.timeRange).toBe("1Y");
    expect(result.current.sortBy).toBe("price");
    expect(
      result.current.sortedListings.map((row) => row.distributorId),
    ).toEqual(["a", "b", "c", "d"]);
  });

  it("computes up, down and flat trends from each history", () => {
    state.listings = [
      listing("down", 100, {
        priceHistory: [
          { date: "2026-01-01T00:00:00.000Z", price: 200 },
          { date: "2026-02-01T00:00:00.000Z", price: 100 },
        ],
      }),
      listing("up", 200, {
        priceHistory: [
          { date: "2026-01-01T00:00:00.000Z", price: 100 },
          { date: "2026-02-01T00:00:00.000Z", price: 200 },
        ],
      }),
      listing("flat", 100.2, {
        priceHistory: [
          { date: "2026-01-01T00:00:00.000Z", price: 100 },
          { date: "2026-02-01T00:00:00.000Z", price: 100.2 },
        ],
      }),
    ];
    const { result } = renderHook(() => useCompareScreen());

    expect(result.current.priceTrends.get("down")).toEqual({
      pct: 50,
      dir: "down",
    });
    expect(result.current.priceTrends.get("up")).toEqual({
      pct: 100,
      dir: "up",
    });
    expect(result.current.priceTrends.get("flat")).toEqual({
      pct: expect.closeTo(0.2, 5),
      dir: "flat",
    });
  });

  it("creates a 5% below-market alert from the best in-stock offer", async () => {
    state.listings = [
      listing("a", 100),
      listing("b", 50, { stockStatus: "out_of_stock" }),
    ];
    const { result } = renderHook(() => useCompareScreen());

    await act(async () => {
      await result.current.handleCrossAlert();
    });

    expect(mocks.createAlert).toHaveBeenCalledWith({
      productId: "p1",
      productName: "Product One",
      targetPrice: 95,
      currency: "USD",
    });
    expect(mocks.showToast).toHaveBeenCalledWith(
      "Alert created — watching below USD 95.00",
      "success",
    );
  });

  it("refuses a cross-alert when nothing is in stock", async () => {
    state.listings = [listing("a", 100, { stockStatus: "out_of_stock" })];
    const { result } = renderHook(() => useCompareScreen());

    await act(async () => {
      await result.current.handleCrossAlert();
    });

    expect(mocks.createAlert).not.toHaveBeenCalled();
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "No in-stock distributors",
      expect.any(String),
    );
  });

  it("reports duplicate and unsaved alerts without claiming success", async () => {
    const { result } = renderHook(() => useCompareScreen());

    mocks.createAlert.mockResolvedValueOnce({
      saved: true,
      scheduled: true,
      reason: "duplicate",
    });
    await act(async () => {
      await result.current.handleCrossAlert();
    });
    expect(mocks.showToast).toHaveBeenCalledWith(
      "That alert already exists",
      "info",
    );

    mocks.createAlert.mockResolvedValueOnce({ saved: false });
    await act(async () => {
      await result.current.handleCrossAlert();
    });
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Couldn't create alert",
      expect.any(String),
    );
  });

  it("exports CSV history and reports when there is none", async () => {
    const { result } = renderHook(() => useCompareScreen());
    await act(async () => {
      await result.current.handleExportCsv();
    });

    expect(mocks.exportCsv).toHaveBeenCalledWith(
      "date,price",
      expect.stringMatching(/^p1-price-history-\d{4}-\d{2}-\d{2}\.csv$/),
    );
    expect(mocks.showToast).toHaveBeenCalledWith(
      "Price history exported",
      "success",
    );

    mocks.exportCsv.mockResolvedValue(false);
    state.listings = [listing("a", 100, { priceHistory: [] })];
    const empty = renderHook(() => useCompareScreen());
    await act(async () => {
      await empty.result.current.handleExportCsv();
    });
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Nothing to export",
      expect.any(String),
    );
  });

  it("shares the comparison as text when image capture is unavailable", async () => {
    mocks.shareText.mockResolvedValue("copied");
    const { result } = renderHook(() => useCompareScreen());

    await act(async () => {
      await result.current.handleShare();
    });

    expect(mocks.capture).toHaveBeenCalled();
    expect(mocks.shareText).toHaveBeenCalledWith(
      expect.stringContaining("Product One"),
      "Product One",
    );
    expect(mocks.showToast).toHaveBeenCalledWith(
      "Copied to clipboard",
      "success",
    );
  });
});
