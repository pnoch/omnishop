import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { Product } from "../../lib/types";

const mockStorage = vi.hoisted(() => ({
  recordRecentProduct: vi.fn(async () => {}),
  getWatchlist: vi.fn(),
  getSettings: vi.fn(),
  updateProductSourcing: vi.fn(),
}));

vi.mock("../src/storage", () => ({ storage: mockStorage }));

import { useSourcing } from "../src/hooks/use-sourcing";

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
    quantity: 2,
    targetSellPrice: 400,
    listings: [listing("balticnetworks-us", 120), listing("linktechs-us", 100)],
  },
  {
    id: "p2",
    name: "P2",
    listings: [listing("balticnetworks-us", 200)],
  },
] as unknown as Product[];

beforeEach(() => {
  vi.clearAllMocks();
  mockStorage.getWatchlist.mockResolvedValue(products);
  mockStorage.getSettings.mockResolvedValue({
    shipToCountry: "TH",
    displayCurrency: "USD",
  });
  mockStorage.updateProductSourcing.mockResolvedValue(undefined);
});

describe("useSourcing", () => {
  it("computes lines and the summary from settings and the watchlist", async () => {
    const { result } = renderHook(() => useSourcing());

    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.destination).toEqual({
      countryCode: "TH",
      currency: "USD",
    });
    expect(result.current.summary?.lines).toHaveLength(2);
    const line = result.current.summary?.lines.find((l) => l.productId === "p1");
    expect(line?.quantity).toBe(2);
    expect(line?.buyUnit).toBeGreaterThan(0);
    expect(result.current.summary?.totalOutlay).toBeGreaterThan(0);
  });

  it("has no summary until a destination is configured", async () => {
    mockStorage.getSettings.mockResolvedValue({});

    const { result } = renderHook(() => useSourcing());

    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.destination).toBeNull();
    expect(result.current.summary).toBeNull();
  });

  it("persists sourcing fields in the destination currency and reloads", async () => {
    const { result } = renderHook(() => useSourcing());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    const loadsBefore = mockStorage.getWatchlist.mock.calls.length;

    await act(async () => {
      await result.current.saveSourcing("p1", {
        quantity: 3,
        targetSellPrice: 450,
      });
    });

    expect(mockStorage.updateProductSourcing).toHaveBeenCalledWith("p1", {
      quantity: 3,
      targetSellPrice: 450,
      sellCurrency: "USD",
    });
    expect(mockStorage.getWatchlist.mock.calls.length).toBe(loadsBefore + 1);
  });

  it("surfaces a storage failure", async () => {
    mockStorage.getWatchlist.mockRejectedValue(new Error("disk gone"));

    const { result } = renderHook(() => useSourcing());

    await waitFor(() => expect(result.current.loadError).toBe("disk gone"));
    expect(result.current.loaded).toBe(false);
  });
});
