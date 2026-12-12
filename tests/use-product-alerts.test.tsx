// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  platform: "web",
}));

const mocks = vi.hoisted(() => ({
  createAlert: vi.fn(),
  showAlert: vi.fn(),
  suggest: vi.fn(),
}));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return state.platform;
    },
  },
}));

vi.mock("expo-haptics", () => ({
  impactAsync: vi.fn(),
  notificationAsync: vi.fn(),
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success", Error: "error" },
}));

vi.mock("@/lib/create-price-alert", () => ({
  createPriceAlert: mocks.createAlert,
}));
vi.mock("@/lib/alert", () => ({ showAlert: mocks.showAlert }));
vi.mock("@/lib/alert-suggestions", () => ({
  suggestAlertPrices: mocks.suggest,
}));
vi.mock("@shared/distributors", () => ({
  getDistributorById: (id: string) => ({
    id,
    name: id.toUpperCase(),
    countryCode: "US",
  }),
}));

import { useProductAlerts } from "../hooks/use-product-alerts";

function listing(
  id: string,
  price: number,
  stockStatus = "in_stock",
): any {
  return {
    distributorId: id,
    price,
    currency: "USD",
    stockStatus,
    url: "",
    lastChecked: "2026-01-01T00:00:00.000Z",
    priceHistory: [],
  };
}

const product = { id: "p1", name: "Product One" };

function setup(overrides: Record<string, unknown> = {}) {
  const setAlerts = vi.fn();
  const showToast = vi.fn();
  const props = {
    id: "p1",
    product,
    listings: [listing("a", 100), listing("b", 80), listing("c", 200, "out_of_stock")],
    visibleListings: [
      listing("a", 100),
      listing("b", 80),
      listing("a", 100),
      listing("c", 200, "out_of_stock"),
    ],
    displayCurrency: "USD",
    setAlerts,
    showToast,
    ...overrides,
  };
  const hook = renderHook(() => useProductAlerts(props as any));
  return { ...hook, setAlerts, showToast };
}

beforeEach(() => {
  state.platform = "web";
  mocks.createAlert.mockReset().mockResolvedValue({
    saved: true,
    scheduled: true,
    alert: { id: "new-alert" },
  });
  mocks.showAlert.mockReset();
  mocks.suggest
    .mockReset()
    .mockReturnValue([{ key: "near_low", label: "Near low", price: 90 }]);
});

afterEach(cleanup);

describe("useProductAlerts", () => {
  it("derives the baseline, presets, suggestions and distributors", () => {
    const { result } = setup();

    expect(result.current.alertPercentOptions).toEqual([
      { percent: 5, target: 76 },
      { percent: 10, target: 72 },
      { percent: 15, target: 68 },
      { percent: 20, target: 64 },
    ]);
    expect(result.current.alertSuggestions).toEqual([
      { key: "near_low", label: "Near low", price: 90 },
    ]);
    expect(result.current.alertDistributors).toEqual([
      { id: "a", name: "A", countryCode: "US" },
      { id: "b", name: "B", countryCode: "US" },
      { id: "c", name: "C", countryCode: "US" },
    ]);
  });

  it("hides percentage presets without an in-stock baseline", () => {
    const { result } = setup({
      listings: [listing("a", 100, "out_of_stock")],
      visibleListings: [listing("a", 100, "out_of_stock")],
    });

    expect(result.current.alertPercentOptions).toEqual([]);
    act(() => result.current.handleSelectPercent(10));
    expect(result.current.alertPercent).toBeNull();
    expect(result.current.alertPrice).toBe("");
  });

  it("selects a percentage and clears it when the target changes", () => {
    const { result } = setup();

    act(() => result.current.handleSelectPercent(10));
    expect(result.current.alertPercent).toBe(10);
    expect(result.current.alertBaseline).toBe(80);
    expect(result.current.alertPrice).toBe("72");

    act(() => result.current.setAlertPrice("50"));
    expect(result.current.alertPercent).toBeNull();
    expect(result.current.alertBaseline).toBeNull();
    expect(result.current.alertPrice).toBe("50");

    act(() => result.current.handleSelectPercent(5));
    act(() => result.current.setAlertDirection("rise"));
    expect(result.current.alertPercent).toBeNull();
    expect(result.current.alertBaseline).toBeNull();

    act(() => result.current.handleSelectPercent(5));
    act(() => result.current.setAlertCurrency("USD"));
    expect(result.current.alertPercent).toBeNull();

    act(() => result.current.handleSelectPercent(5));
    act(() => result.current.setAlertDistributorId("b"));
    expect(result.current.alertPercent).toBeNull();
    expect(result.current.alertDistributorId).toBe("b");
  });

  it("opens the sheet at a distributor with a clean absolute target", () => {
    const { result } = setup();

    act(() => result.current.handleSelectPercent(10));
    act(() => result.current.handleSetTarget("b"));

    expect(result.current.alertModalVisible).toBe(true);
    expect(result.current.alertDistributorId).toBe("b");
    expect(result.current.alertDirection).toBe("drop");
    expect(result.current.alertPrice).toBe("");
    expect(result.current.alertPercent).toBeNull();
    expect(result.current.alertBaseline).toBeNull();
  });

  it("rejects an invalid target price", async () => {
    const { result } = setup();
    act(() => result.current.setAlertPrice("nope"));

    await act(async () => {
      await result.current.handleSetAlert();
    });

    expect(mocks.createAlert).not.toHaveBeenCalled();
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Invalid Price",
      expect.any(String),
    );
  });

  it("creates an absolute alert, appends it and closes the sheet", async () => {
    const { result, setAlerts, showToast } = setup();
    act(() => result.current.setAlertPrice("75"));

    await act(async () => {
      await result.current.handleSetAlert();
    });

    expect(mocks.createAlert).toHaveBeenCalledWith({
      productId: "p1",
      productName: "Product One",
      targetPrice: 75,
      currency: "USD",
      distributorId: undefined,
      direction: "drop",
    });
    expect(setAlerts).toHaveBeenCalledTimes(1);
    expect(setAlerts.mock.calls[0]![0]([])).toEqual([{ id: "new-alert" }]);
    expect(result.current.alertModalVisible).toBe(false);
    expect(result.current.alertPrice).toBe("");
    expect(showToast).toHaveBeenCalledWith(
      expect.stringContaining("Alert set"),
      "success",
    );
  });

  it("passes the percentage baseline when the target came from a preset", async () => {
    const { result } = setup();
    act(() => result.current.handleSelectPercent(10));

    await act(async () => {
      await result.current.handleSetAlert();
    });

    expect(mocks.createAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        targetPrice: 72,
        dropPercent: 10,
        baselinePrice: 80,
        direction: "drop",
      }),
    );
  });

  it("omits percentage metadata for a rise alert", async () => {
    const { result } = setup();
    act(() => result.current.setAlertDirection("rise"));
    act(() => result.current.setAlertPrice("120"));

    await act(async () => {
      await result.current.handleSetAlert();
    });

    const payload = mocks.createAlert.mock.calls[0]![0];
    expect(payload).toMatchObject({ targetPrice: 120, direction: "rise" });
    expect(payload).not.toHaveProperty("dropPercent");
    expect(payload).not.toHaveProperty("baselinePrice");
  });

  it("reports duplicate and unsaved alerts without appending", async () => {
    const { result, setAlerts, showToast } = setup();
    act(() => result.current.handleSetTarget("b"));
    act(() => result.current.setAlertPrice("75"));

    mocks.createAlert.mockResolvedValueOnce({
      saved: true,
      scheduled: true,
      reason: "duplicate",
    });
    await act(async () => {
      await result.current.handleSetAlert();
    });
    expect(showToast).toHaveBeenCalledWith("That alert already exists", "info");
    expect(setAlerts).not.toHaveBeenCalled();
    expect(result.current.alertModalVisible).toBe(true);

    mocks.createAlert.mockResolvedValueOnce({ saved: false });
    act(() => result.current.setAlertPrice("74"));
    await act(async () => {
      await result.current.handleSetAlert();
    });
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Couldn't create alert",
      expect.any(String),
    );
    expect(setAlerts).not.toHaveBeenCalled();
  });

  it("creates a best-offer alert from a listing", async () => {
    const { result, setAlerts, showToast } = setup();

    await act(async () => {
      await result.current.handleSetBestAlert(listing("b", 80), 72);
    });

    expect(mocks.createAlert).toHaveBeenCalledWith({
      productId: "p1",
      productName: "Product One",
      targetPrice: 72,
      currency: "USD",
      distributorId: "b",
    });
    expect(setAlerts).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith(
      expect.stringContaining("Alert created"),
      "success",
    );
  });

  it("reports a failed best-offer alert", async () => {
    const { result } = setup();
    mocks.createAlert.mockRejectedValueOnce(new Error("offline"));

    await act(async () => {
      await result.current.handleSetBestAlert(listing("b", 80), 72);
    });

    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Couldn't create alert",
      expect.any(String),
    );
    expect(result.current.creatingAlert).toBe(false);
  });
});
