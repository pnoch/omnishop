import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import type { Product } from "../../lib/types";

const mockStorage = vi.hoisted(() => ({
  recordRecentProduct: vi.fn(async () => {}),
  getWatchlist: vi.fn(),
  getSettings: vi.fn(),
}));

vi.mock("../src/storage", () => ({ storage: mockStorage }));

import { useBuildOrder } from "../src/hooks/use-build-order";

// Two real USD distributors that ship to TH: baltic carries both products,
// linktechs carries p1 cheaper. Mirrors tests/build-order.test.ts.
function listing(distributorId: string, price: number) {
  return {
    distributorId,
    productId: "x",
    price,
    currency: "USD",
    stockStatus: "in_stock",
    url: "",
    lastChecked: "2026-01-01T00:00:00.000Z",
    priceHistory: [],
  };
}

const products = [
  {
    id: "p1",
    name: "P1",
    listings: [listing("balticnetworks-us", 120), listing("linktechs-us", 100)],
  },
  {
    id: "p2",
    name: "P2",
    listings: [listing("balticnetworks-us", 200)],
  },
  {
    id: "p3",
    name: "P3",
    acquiredAt: "2026-01-01T00:00:00.000Z",
    listings: [listing("balticnetworks-us", 50)],
  },
] as unknown as Product[];

beforeEach(() => {
  vi.clearAllMocks();
  mockStorage.getWatchlist.mockResolvedValue(products);
  mockStorage.getSettings.mockResolvedValue({
    shipToCountry: "TH",
    displayCurrency: "USD",
  });
});

describe("useBuildOrder", () => {
  it("maps settings to a destination and drops acquired parts", async () => {
    const { result } = renderHook(() => useBuildOrder());

    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.destination).toEqual({
      countryCode: "TH",
      currency: "USD",
    });
    expect(result.current.active.map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(
      result.current.comparison?.split.stores
        .map((s) => s.distributorId)
        .sort(),
    ).toEqual(["balticnetworks-us", "linktechs-us"]);
  });

  it("has no comparison until a destination is configured", async () => {
    mockStorage.getSettings.mockResolvedValue({});

    const { result } = renderHook(() => useBuildOrder());

    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.destination).toBeNull();
    expect(result.current.comparison).toBeNull();
  });

  it("surfaces a storage failure instead of an empty plan", async () => {
    mockStorage.getWatchlist.mockRejectedValue(new Error("disk gone"));

    const { result } = renderHook(() => useBuildOrder());

    await waitFor(() => expect(result.current.loadError).toBe("disk gone"));
    expect(result.current.loaded).toBe(false);
  });
});
