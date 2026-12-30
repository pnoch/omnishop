import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getApiBaseUrl } from "../constants/oauth";
import { checkHealth } from "../lib/health";
import {
  applyServerPrice,
  cachedOffersToListings,
  composeLiveListings,
  deriveConnectionStatus,
  deriveListingQueries,
  listingTargets,
  mergeListingsByDistributor,
} from "../lib/live-prices";
import type {
  DistributorListing,
  PricePoint,
  ServerPriceResult,
} from "../lib/types";

vi.mock("../constants/oauth", () => ({
  getApiBaseUrl: vi.fn(),
  isServerConfigured: vi.fn(() => true),
}));

vi.mock("../lib/server-prices", () => ({
  fetchServerPrice: vi.fn(),
}));

const mockFetch = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", mockFetch);
  mockFetch.mockReset();
});

function listing(
  overrides: Partial<DistributorListing> = {},
): DistributorListing {
  return {
    distributorId: "dist-1",
    productId: "p1",
    price: 100,
    currency: "USD",
    stockStatus: "out_of_stock",
    url: "https://example.com",
    lastChecked: "2026-08-01T00:00:00.000Z",
    priceHistory: [],
    ...overrides,
  };
}

function point(date: string, price: number): PricePoint {
  return { date, price, currency: "USD", stockStatus: "in_stock" };
}

function serverResult(
  overrides: Partial<ServerPriceResult> = {},
): ServerPriceResult {
  return {
    snapshot: {
      price: 90,
      currency: "USD",
      stockStatus: "in_stock",
      url: "https://example.com",
      fetchedAt: Date.now(),
    },
    history: [],
    ...overrides,
  };
}

describe("deriveConnectionStatus", () => {
  it("is connected when reachable and authenticated", () => {
    expect(
      deriveConnectionStatus({ reachable: true, isAuthenticated: true, configured: true }),
    ).toBe("connected");
  });

  it("is signed-out when reachable but not authenticated", () => {
    expect(
      deriveConnectionStatus({ reachable: true, isAuthenticated: false, configured: true }),
    ).toBe("signed-out");
  });

  it("is offline when not reachable regardless of auth", () => {
    expect(
      deriveConnectionStatus({ reachable: false, isAuthenticated: true, configured: true }),
    ).toBe("offline");
    expect(
      deriveConnectionStatus({ reachable: false, isAuthenticated: false, configured: true }),
    ).toBe("offline");
  });

  it("is local when no server is configured", () => {
    expect(
      deriveConnectionStatus({ reachable: false, isAuthenticated: false, configured: false }),
    ).toBe("local");
    expect(
      deriveConnectionStatus({ reachable: true, isAuthenticated: true, configured: false }),
    ).toBe("local");
  });
});

describe("checkHealth", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns true on 2xx", async () => {
    vi.mocked(getApiBaseUrl).mockReturnValue("https://api.example.com");
    mockFetch.mockResolvedValue({ ok: true });
    await expect(checkHealth()).resolves.toBe(true);
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.example.com/api/health",
      expect.objectContaining({ signal: expect.any(Object) }),
    );
  });

  it("returns false on non-2xx", async () => {
    vi.mocked(getApiBaseUrl).mockReturnValue("https://api.example.com");
    mockFetch.mockResolvedValue({ ok: false });
    await expect(checkHealth()).resolves.toBe(false);
  });

  it("returns false on network error", async () => {
    vi.mocked(getApiBaseUrl).mockReturnValue("https://api.example.com");
    mockFetch.mockRejectedValue(new Error("network down"));
    await expect(checkHealth()).resolves.toBe(false);
  });

  it("returns false when base URL is empty", async () => {
    vi.mocked(getApiBaseUrl).mockReturnValue("");
    await expect(checkHealth()).resolves.toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe("applyServerPrice", () => {
  it("keeps a cached quote on its fetch day when reopened after midnight", () => {
    vi.useFakeTimers();
    try {
      const date = "2026-12-27T23:45:00.000Z";
      vi.setSystemTime(new Date(date));
      const cached = serverResult({ history: [point(date, 90)] });
      vi.setSystemTime(new Date("2026-12-28T00:15:00Z"));
      const result = applyServerPrice(listing(), cached);
      expect(result).toMatchObject({ lastChecked: date, priceHistory: [point(date, 90)] });
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns the listing unchanged when serverResult is null", () => {
    const l = listing();
    expect(applyServerPrice(l, null)).toBe(l);
  });

  it("overrides price, stock, url and lastChecked from the snapshot", () => {
    const l = listing();
    const result = applyServerPrice(l, serverResult());
    expect(result.price).toBe(90);
    expect(result.stockStatus).toBe("in_stock");
    expect(result.url).toBe("https://example.com");
    expect(result.lastChecked).not.toBe(l.lastChecked);
  });

  it("appends the snapshot point to the merged history", () => {
    const l = listing({
      priceHistory: [point("2026-08-10T09:00:00.000Z", 100)],
    });
    const result = applyServerPrice(l, serverResult({ history: [] }));
    expect(result.priceHistory).toHaveLength(2);
    expect(result.priceHistory[1].price).toBe(90);
    expect(result.priceHistory[1].stockStatus).toBe("in_stock");
  });

  it("merges server history when the snapshot is absent", () => {
    const l = listing({
      priceHistory: [point("2026-08-10T09:00:00.000Z", 100)],
    });
    const result = applyServerPrice(
      l,
      serverResult({
        snapshot: null,
        history: [point("2026-08-11T09:00:00.000Z", 95)],
      }),
    );
    expect(result.priceHistory).toHaveLength(2);
    expect(result.price).toBe(100);
    expect(result.stockStatus).toBe("out_of_stock");
  });

  it("treats a stale snapshot like an absent one (history only, no price change)", () => {
    const l = listing({
      priceHistory: [point("2026-08-10T09:00:00.000Z", 100)],
    });
    const result = applyServerPrice(
      l,
      serverResult({
        snapshot: {
          price: 90,
          currency: "USD",
          stockStatus: "in_stock",
          url: "https://example.com",
          fetchedAt: Date.now() - 3 * 60 * 60 * 1000,
        },
        history: [point("2026-08-11T09:00:00.000Z", 95)],
      }),
    );
    expect(result.price).toBe(100);
    expect(result.stockStatus).toBe("out_of_stock");
    expect(result.priceHistory).toHaveLength(2);
  });
});

describe("composeLiveListings", () => {
  it("maps each seed through applyServerPrice", () => {
    const seeds = [listing(), listing({ distributorId: "dist-2" })];
    const results = [serverResult(), null];
    const composed = composeLiveListings(seeds, results);
    expect(composed[0].price).toBe(90);
    expect(composed[1].price).toBe(100);
  });
});

describe("deriveListingQueries", () => {
  it("builds one query config per listing keyed by distributor and model", () => {
    const queries = deriveListingQueries("MODEL-1", [
      listing({ distributorId: "dist-1" }),
      listing({ distributorId: "dist-2" }),
    ]);
    expect(queries).toHaveLength(2);
    expect(queries[0].queryKey).toEqual(["price", "dist-1", "MODEL-1"]);
    expect(queries[1].queryKey).toEqual(["price", "dist-2", "MODEL-1"]);
    expect(queries[0].staleTime).toBe(60_000);
    expect(queries[0].retry).toBe(1);
    expect(typeof queries[0].queryFn).toBe("function");
  });
});

describe("cached offer previews", () => {
  const now = Date.parse("2026-12-30T00:00:00.000Z");
  const offer = (overrides: Record<string, unknown> = {}) => ({
    distributorId: "linitx-uk",
    productId: "mikrotik-crs326-24s",
    modelNumber: "CRS326-24S+2Q+RM",
    category: "Networking Switch",
    price: 479.99,
    currency: "GBP",
    stockStatus: "in_stock" as const,
    url: "https://linitx.com/product/test",
    fetchedAt: now - 60_000,
    ...overrides,
  });

  it("converts fresh matching cached offers into listings", () => {
    const rows = cachedOffersToListings(
      [
        offer(),
        offer({ distributorId: "stale", fetchedAt: now - 2 * 60 * 60_000 }),
        offer({ distributorId: "wrong", productId: "other" }),
        offer({ distributorId: "unknown", stockStatus: "out_of_stock" }),
      ],
      "mikrotik-crs326-24s",
      now,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      distributorId: "linitx-uk",
      price: 479.99,
      currency: "GBP",
      stockStatus: "in_stock",
      lastChecked: "2026-12-29T23:59:00.000Z",
    });
    expect(rows[0].priceHistory).toHaveLength(1);
  });

  it("merges preview listings by distributor and keeps the freshest quote", () => {
    const older = listing({
      distributorId: "linitx-uk",
      price: 500,
      lastChecked: "2026-12-29T11:00:00.000Z",
    });
    const newer = listing({
      distributorId: "linitx-uk",
      price: 480,
      lastChecked: "2026-12-29T12:00:00.000Z",
    });
    const other = listing({
      distributorId: "duxtel-au",
      price: 1035,
      lastChecked: "2026-12-29T10:00:00.000Z",
    });
    const merged = mergeListingsByDistributor([older, other], undefined, [newer]);
    expect(merged.map((row) => [row.distributorId, row.price])).toEqual([
      ["linitx-uk", 480],
      ["duxtel-au", 1035],
    ]);
  });
});

describe("listingTargets", () => {
  const id = "mikrotik-crs804-4ddq-hrm";

  it("retains distributor identities and URLs without any sample offer fields", () => {
    const targets = listingTargets(id, []);
    expect(targets[0]).toEqual({
      distributorId: "server2u-my",
      productId: id,
      url: "https://server2u.com/shop/crs804-4ddq-hrm-mikrotik-crs804-4ddq-hrm-400g-master-switch-66247",
    });
    expect(composeLiveListings(targets, [null, serverResult({ snapshot: null })])).toEqual([]);
  });

  it("does not backfill a single real point or duplicate its distributor", () => {
    const real = listing({ productId: id, distributorId: "server2u-my", priceHistory: [point(new Date().toISOString(), 80)] });
    const targets = listingTargets(id, [real]);
    expect(targets.filter(t => t.distributorId === real.distributorId)).toEqual([real]);
    expect(composeLiveListings(targets, [])).toEqual([real]);
  });

  it("creates a listing only for the matching fresh result", () => {
    const targets = listingTargets(id, []);
    const offers = composeLiveListings(targets, [null, serverResult()]);
    expect(offers).toHaveLength(1);
    expect(offers[0]).toMatchObject({ distributorId: targets[1].distributorId, price: 90, stockStatus: "in_stock" });
    expect(offers[0].priceHistory.map(p => p.price)).toEqual([90]);
  });
});
