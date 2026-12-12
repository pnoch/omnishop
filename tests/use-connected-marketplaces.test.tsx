// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const MISSING_CONTEXT =
  "Open this screen from a product listing or a search result to verify access.";

const state = vi.hoisted(() => ({
  params: {} as Record<string, string | string[] | undefined>,
  products: [] as any[],
  connections: [] as any[],
  preferences: { requestedArea: "Bangkok", requestedRadiusKm: 10 },
  loaded: true,
  host: null as any,
  allowed: true,
  verification: { kind: "verified" },
  disconnectResult: { outcome: "complete" } as any,
}));

const mocks = vi.hoisted(() => ({
  getWatchlist: vi.fn(),
  beginVerification: vi.fn(),
  completeVerification: vi.fn(),
  disconnect: vi.fn(),
  snapshot: vi.fn(),
  evaluateProbe: vi.fn(),
  showAlert: vi.fn(),
  parseShopee: vi.fn(),
  parseLazada: vi.fn(),
  facebookReader: vi.fn(),
}));

vi.mock("react-native", () => ({ Platform: { OS: "web" } }));
vi.mock("expo-haptics", () => ({
  impactAsync: vi.fn(),
  ImpactFeedbackStyle: { Light: "light" },
}));

vi.mock("expo-router", () => ({
  useLocalSearchParams: () => state.params,
}));

vi.mock("@/hooks/use-marketplace-connections", () => ({
  useMarketplaceConnections: () => ({
    loaded: state.loaded,
    connections: state.connections,
    preferences: state.preferences,
    beginVerification: mocks.beginVerification,
    completeVerification: mocks.completeVerification,
    disconnect: mocks.disconnect,
  }),
}));

vi.mock("@/lib/storage", () => ({ getWatchlist: mocks.getWatchlist }));
vi.mock("@/lib/alert", () => ({ showAlert: mocks.showAlert }));

vi.mock("@/lib/marketplace/connections", () => ({
  MARKETPLACE_SITE_CONFIG: {
    shopee: { label: "Shopee" },
    lazada: { label: "Lazada" },
    facebook: { label: "Facebook" },
  },
  isMarketplaceUrlAllowed: () => state.allowed,
  marketplaceHomeUrl: (site: string) => `https://${site}.home`,
}));

vi.mock("@/lib/marketplace/fb-search", () => ({
  buildFbSearchUrl: (options: { query: string }) =>
    `https://fb/search?q=${encodeURIComponent(options.query)}`,
  evaluateProbe: mocks.evaluateProbe,
  facebookListingReader: mocks.facebookReader,
}));

vi.mock("@/lib/scrapers/shopee-price", () => ({
  parseShopeePrice: mocks.parseShopee,
}));
vi.mock("@/lib/scrapers/lazada-th", () => ({
  parseLazadaPrice: mocks.parseLazada,
}));
vi.mock("@/lib/scrapers/webview-host", () => ({
  getWebViewHost: () => state.host,
}));

import { useConnectedMarketplaces } from "../hooks/use-connected-marketplaces";

const shopeeProduct = {
  id: "p1",
  name: "Shopee Product",
  marketplace: {
    platform: "shopee",
    canonicalUrl: "https://shopee.co.th/item/1",
    shopId: "s1",
    itemId: "i1",
  },
};
const lazadaProduct = {
  id: "p2",
  name: "Lazada Product",
  marketplace: {
    platform: "lazada",
    canonicalUrl: "https://lazada.co.th/item/2",
    itemId: "i2",
    skuId: "sku2",
  },
};
const plainProduct = { id: "p3", name: "Plain" };

beforeEach(() => {
  state.params = {};
  state.products = [shopeeProduct, lazadaProduct, plainProduct];
  state.connections = [
    { site: "shopee", verification: { kind: "connected" } },
    { site: "lazada", verification: { kind: "checking" } },
  ];
  state.preferences = { requestedArea: "Bangkok", requestedRadiusKm: 10 };
  state.loaded = true;
  state.host = { snapshot: mocks.snapshot };
  state.allowed = true;
  state.verification = { kind: "verified" };
  state.disconnectResult = { outcome: "complete" };

  mocks.getWatchlist.mockReset().mockResolvedValue(state.products);
  mocks.beginVerification.mockReset().mockReturnValue(7);
  mocks.completeVerification.mockReset().mockResolvedValue(undefined);
  mocks.disconnect
    .mockReset()
    .mockImplementation(async () => state.disconnectResult);
  mocks.snapshot
    .mockReset()
    .mockResolvedValue({ html: "<html>", url: "https://shopee.co.th/item/1" });
  mocks.evaluateProbe.mockReset().mockImplementation(() => state.verification);
  mocks.showAlert.mockReset();
  mocks.parseShopee.mockReset().mockReturnValue({ price: 99 });
  mocks.parseLazada.mockReset().mockReturnValue({ price: 89 });
  mocks.facebookReader.mockReset().mockReturnValue(() => ({
    identityMatched: true,
    price: 50,
  }));
});

afterEach(cleanup);

async function rendered(params: Record<string, string> = {}) {
  state.params = params;
  const hook = renderHook(() => useConnectedMarketplaces());
  await act(async () => {
    await Promise.resolve();
  });
  return hook;
}

describe("useConnectedMarketplaces", () => {
  it("exposes connections, busy sites and the default order", async () => {
    const { result } = await rendered();

    expect(result.current.loaded).toBe(true);
    expect(result.current.connections).toEqual(state.connections);
    expect([...result.current.busySites]).toEqual(["lazada"]);
    expect(result.current.orderedConnections).toEqual(state.connections);
  });

  it("opens a listing plan for the matching marketplace product", async () => {
    const { result } = await rendered({ site: "shopee", productId: "p1" });

    act(() => result.current.handleConnect("shopee"));

    expect(result.current.openPlan).toMatchObject({
      site: "shopee",
      capability: { kind: "listing", productId: "p1" },
      url: "https://shopee.co.th/item/1",
      canVerify: true,
    });
    expect(result.current.openPlan?.product?.id).toBe("p1");
  });

  it("falls back to the marketplace home when the canonical URL is not allowed", async () => {
    state.allowed = false;
    const { result } = await rendered({ site: "shopee", productId: "p1" });

    act(() => result.current.handleConnect("shopee"));

    expect(result.current.openPlan).toMatchObject({
      url: "https://shopee.home",
      canVerify: true,
    });
  });

  it("builds a Facebook search plan from the keyword and area", async () => {
    const { result } = await rendered({
      site: "facebook",
      keyword: "mikrotik",
    });

    act(() => result.current.handleConnect("facebook"));

    expect(result.current.openPlan).toMatchObject({
      site: "facebook",
      capability: { kind: "search", query: "mikrotik" },
      url: "https://fb/search?q=mikrotik",
      canVerify: true,
    });
  });

  it("returns a navigation plan when the product belongs to another site", async () => {
    const { result } = await rendered({ site: "shopee", productId: "p2" });

    act(() => result.current.handleConnect("shopee"));

    expect(result.current.openPlan).toMatchObject({
      site: "shopee",
      capability: { kind: "navigation" },
      url: "https://shopee.home",
      canVerify: false,
    });
  });

  it("moves the deep-linked site first", async () => {
    const { result } = await rendered({ site: "lazada" });

    expect(result.current.orderedConnections.map((c) => c.site)).toEqual([
      "lazada",
      "shopee",
    ]);
  });

  it("verifies a listing, reads the price and completes the probe", async () => {
    const { result } = await rendered({ site: "shopee", productId: "p1" });
    act(() => result.current.handleConnect("shopee"));

    act(() => result.current.handleDone());

    await waitFor(() =>
      expect(mocks.completeVerification).toHaveBeenCalledWith(
        "shopee",
        7,
        state.verification,
      ),
    );
    expect(mocks.beginVerification).toHaveBeenCalledWith("shopee");
    expect(mocks.snapshot).toHaveBeenCalledWith("https://shopee.co.th/item/1", {
      timeoutMs: 25_000,
    });

    const probe = mocks.evaluateProbe.mock.calls[0]![0];
    expect(probe).toMatchObject({
      capability: { kind: "listing", productId: "p1" },
      snapshot: { html: "<html>" },
    });
    const reading = probe.readListing({ html: "<html>" });
    expect(mocks.parseShopee).toHaveBeenCalledWith(
      "<html>",
      "s1",
      "i1",
    );
    expect(reading).toEqual({ identityMatched: true, price: 99 });
  });

  it("completes as unavailable when no webview host exists", async () => {
    state.host = null;
    const { result } = await rendered({ site: "shopee", productId: "p1" });

    act(() => result.current.handleCheckAgain("shopee"));

    await waitFor(() =>
      expect(mocks.completeVerification).toHaveBeenCalledWith("shopee", 7, {
        kind: "unavailable",
      }),
    );
  });

  it("records a network failure when the snapshot throws", async () => {
    mocks.snapshot.mockRejectedValueOnce(new Error("offline"));
    const { result } = await rendered({ site: "shopee", productId: "p1" });

    act(() => result.current.handleCheckAgain("shopee"));

    await waitFor(() =>
      expect(mocks.completeVerification).toHaveBeenCalledWith("shopee", 7, {
        kind: "unverified",
        checkedAt: expect.any(String),
        reason: "network",
      }),
    );
  });

  it("explains missing context instead of probing navigation", async () => {
    const { result } = await rendered({ site: "shopee", productId: "missing" });

    act(() => result.current.handleCheckAgain("shopee"));

    await waitFor(() =>
      expect(result.current.guidance.shopee).toBe(MISSING_CONTEXT),
    );
    expect(mocks.completeVerification).toHaveBeenCalledWith("shopee", 7, {
      kind: "unverified",
      checkedAt: expect.any(String),
      reason: "missing-context",
    });
    expect(mocks.snapshot).not.toHaveBeenCalled();
    expect(result.current.openPlan).toBeNull();
  });

  it("reports complete, partial and failed disconnects", async () => {
    const { result } = await rendered();

    await act(async () => {
      await result.current.handleDisconnect("shopee");
    });
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Shopee disconnected",
      expect.any(String),
    );
    state.disconnectResult = {
      outcome: "incomplete",
      reason: "cookies remain",
    };
    await act(async () => {
      await result.current.handleDisconnect("lazada");
    });
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Lazada not fully disconnected",
      "cookies remain",
    );

    mocks.disconnect.mockRejectedValueOnce(new Error("boom"));
    await act(async () => {
      await result.current.handleDisconnect("facebook");
    });
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Disconnect failed",
      expect.any(String),
    );
  });
});
