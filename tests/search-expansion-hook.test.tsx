// @vitest-environment jsdom
import { renderHook, act, cleanup, waitFor } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { useGroupedSearch, type SearchApi } from "../hooks/use-grouped-search";
import type { EbaySearchResult } from "../shared/ebay-search";
import { PRODUCT_CATALOG } from "@shared/catalog";
afterEach(cleanup);
it("saves shopping preferences without closing the comparison", async () => {
  const p = PRODUCT_CATALOG[0];
  const patch = { shipToCountry: "TH", displayCurrency: "THB" };
  const api = { ...provider(), updateSettings: vi.fn(async () => patch) };
  const h = renderHook(() => useGroupedSearch("CRS804", [p], false, api));
  await act(async () => h.result.current.expand(h.result.current.groups[0].id));
  const expanded = h.result.current.expanded;
  await act(async () => h.result.current.setPreferences(patch));
  expect(api.updateSettings).toHaveBeenCalledWith(patch);
  expect(h.result.current.home).toMatchObject(patch);
  expect(h.result.current.expanded).toEqual(expanded);
});
const q = "2017 Volvo XC90 ERAD";
it("checks retail feeds only on submission and discards late results after edits", async () => {
  const pending =
    Promise.withResolvers<{ title: string; host: string; url: string }[]>();
  const stores = vi.fn(() => pending.promise);
  const api = { ...provider(), stores };
  const h = renderHook(
    ({ query, submitted }) => useGroupedSearch(query, [], submitted, api),
    { initialProps: { query: "coffee maker under USD 100", submitted: false } },
  );
  expect(stores).not.toHaveBeenCalled();
  h.rerender({ query: "coffee maker under USD 100", submitted: true });
  expect(stores).toHaveBeenCalledWith(["coffee maker"]);
  h.rerender({ query: "", submitted: false });
  await act(async () =>
    pending.resolve([
      {
        title: "Coffee Maker",
        url: "https://fellowproducts.com/products/aiden",
        host: "fellowproducts.com",
      },
    ]),
  );
  expect(h.result.current.groups).toEqual([]);
  expect(api.web).not.toHaveBeenCalled();
});
it("loads every matching direct-store category for a combined query", async () => {
  const stores = vi.fn(async () => [
    {
      title: "Wireless Keyboard",
      host: "www.keychron.com",
      url: "https://www.keychron.com/products/k",
      store: {
        trackingKey: "retail-keychron-wireless-keyboard-1",
        available: true,
        usd: { min: 50, max: 50 },
        fetchedAt: Date.now(),
      },
    },
    {
      title: "Wireless Mouse",
      host: "www.keychron.com",
      url: "https://www.keychron.com/products/m",
      store: {
        trackingKey: "retail-keychron-wireless-mouse-2",
        available: true,
        usd: { min: 30, max: 30 },
        fetchedAt: Date.now(),
      },
    },
  ]);
  const api = { ...provider(), stores };
  api.ebay.mockResolvedValue({ kind: "empty", source: "api" });
  const h = renderHook(() =>
    useGroupedSearch("wireless keyboard and mouse", [], true, api),
  );
  await waitFor(() => expect(h.result.current.groups).toHaveLength(2));
  expect(stores).toHaveBeenCalledWith([
    "wireless mouse",
    "wireless keyboard",
  ]);
  expect(
    h.result.current.groups.map((g) =>
      g.kind === "link" ? g.item.title : g.kind,
    ),
  ).toEqual(["Wireless Keyboard", "Wireless Mouse"]);
});
it("keeps a known model and a second category in a combined query", async () => {
  const stores = vi.fn(async () => [
    {
      title: "Keychron K8 Wireless Mechanical Keyboard",
      host: "www.keychron.com",
      url: "https://www.keychron.com/products/keychron-k8",
      store: {
        trackingKey: "retail-keychron-wireless-keyboard-1",
        available: true,
        usd: { min: 59.99, max: 59.99 },
        fetchedAt: Date.now(),
      },
    },
    {
      title: "Keychron M3 Wireless Mouse",
      host: "www.keychron.com",
      url: "https://www.keychron.com/products/keychron-m3",
      store: {
        trackingKey: "retail-keychron-wireless-mouse-2",
        available: true,
        usd: { min: 39.99, max: 39.99 },
        fetchedAt: Date.now(),
      },
    },
  ]);
  const api = { ...provider(), stores };
  api.ebay.mockResolvedValue({ kind: "empty", source: "api" });
  const h = renderHook(() =>
    useGroupedSearch("Keychron K8 and wireless mouse", [], true, api),
  );
  await waitFor(() => expect(h.result.current.groups).toHaveLength(2));
  expect(stores).toHaveBeenCalledWith(["wireless mouse"], ["keychron-k8"]);
  expect(
    h.result.current.groups.map((g) =>
      g.kind === "link" ? g.item.title : g.kind,
    ),
  ).toEqual(["Keychron K8 Wireless Mechanical Keyboard", "Keychron M3 Wireless Mouse"]);
});
it("loads a known model retail feed when no category word is typed", async () => {
  const stores = vi.fn(async () => [
    {
      title: "Keychron K8 Wireless Mechanical Keyboard",
      host: "www.keychron.com",
      url: "https://www.keychron.com/products/keychron-k8",
      store: {
        trackingKey: "retail-keychron-wireless-keyboard-1",
        available: true,
        usd: { min: 59.99, max: 59.99 },
        fetchedAt: Date.now(),
      },
    },
  ]);
  const api = { ...provider(), stores };
  api.ebay.mockResolvedValue({ kind: "empty", source: "api" });
  const h = renderHook(() =>
    useGroupedSearch("Keychron K8", [], true, api),
  );
  await waitFor(() => expect(h.result.current.groups).toHaveLength(1));
  expect(stores).toHaveBeenCalledWith([], ["keychron-k8"]);
  expect(h.result.current.groups[0]).toMatchObject({
    kind: "link",
    item: { title: "Keychron K8 Wireless Mechanical Keyboard" },
  });
});
it("offers direct browser searches for a missing consumer item without sending it to Brave", async () => {
  const api = provider();
  api.ebay.mockResolvedValue({ kind: "empty", source: "browser" });
  const h = renderHook(() => useGroupedSearch("coffee maker", [], true, api));
  await waitFor(() => expect(h.result.current.loading).toBe(false), {
    timeout: 2000,
  });
  expect(h.result.current.fallbacks.map((link) => link.title)).toEqual([
    "Google Shopping",
    "Brave Search",
  ]);
  expect(api.web).not.toHaveBeenCalled();
});
it("explains an unavailable vehicle search without suggesting electronics", async () => {
  const api = provider();
  api.ebay.mockResolvedValue({ kind: "unavailable", reason: "blocked" });
  const h = renderHook(() => useGroupedSearch(q, [], true, api));
  await waitFor(() => expect(h.result.current.loading).toBe(false), {
    timeout: 2000,
  });
  expect(h.result.current.emptyMessage).toMatchObject({
    title: "Could not check eBay",
    detail: expect.stringContaining("RRR"),
  });
});
it("keeps only explicitly complete ERAD listings across alternate searches", async () => {
  const api = provider();
  const first = result("2");
  if (first.kind !== "results") throw Error();
  api.ebay.mockImplementation(async (text) => ({
    ...first,
    listings: [
      "ERAD cable only",
      "Complete ERAD seal kit",
      "ERAD motor",
      "Incomplete ERAD assembly",
      "ERAD assembly for parts only",
      ...(text.includes("rear drive unit")
        ? ["Volvo XC90 complete rear drive unit"]
        : []),
    ].map((title, i) => ({
      ...first.listings[0],
      title,
      itemId: String(i),
      url: `https://www.ebay.com/itm/${i}`,
    })),
  }));
  const h = renderHook(() =>
    useGroupedSearch(q + " used complete unit only", [], true, api),
  );
  await waitFor(() => expect(h.result.current.loading).toBe(false), {
    timeout: 2000,
  });
  expect(h.result.current.groups.map((g) => g.id)).toEqual(["ebay:5"]);
});
it("immediately includes a fresh distributor check made after opening search", async () => {
  vi.useFakeTimers();
  try {
    const api = provider();
    const p = PRODUCT_CATALOG[0];
    const h = renderHook(
      (submit: boolean) =>
        useGroupedSearch(
          "CRS326 Sort by lowest delivered cost",
          [p],
          submit,
          api,
        ),
      { initialProps: false },
    );
    vi.setSystemTime(Date.now() + 2000);
    api.cache.mockResolvedValue([
      {
        productId: p.id,
        modelNumber: p.modelNumber,
        category: p.category,
        distributorId: "getic-gr",
        price: 100,
        currency: "EUR",
        stockStatus: "in_stock",
        url: "https://getic.com/p",
        fetchedAt: Date.now(),
      },
    ]);
    await act(async () => h.rerender(true));
    expect(h.result.current.destinationConflict).toBe(true);
    expect(h.result.current.groups[0].offers).toHaveLength(1);
  } finally {
    vi.useRealTimers();
  }
});
it("keeps successful regions without retrying a throttled one", async () => {
  const api = provider();
  const first = result("2");
  if (first.kind !== "results") throw Error();
  api.ebay.mockResolvedValueOnce({
    ...first,
    stopExpansion: true,
    unavailableMarkets: ["GB"],
  });
  const h = renderHook(() => useGroupedSearch(q, [], true, api));
  await waitFor(() => expect(h.result.current.loading).toBe(false), {
    timeout: 2000,
  });
  expect(api.ebay).toHaveBeenCalledTimes(1);
  expect(h.result.current.groups).toHaveLength(2);
});
function result(id: string): EbaySearchResult {
  return {
    kind: "results",
    source: "api",
    listings: ["1", id].map((itemId) => ({
      itemId,
      title: "Motor",
      url: `https://www.ebay.com/itm/${itemId}`,
      condition: itemId === "1" ? "Used" : "Seller refurbished",
      price: 42,
      currency: "USD",
      imageUrl: null,
      seller: null,
      shipping: null,
    })),
  };
}
function provider() {
  return {
    settings: async () => ({}),
    cache: vi.fn<SearchApi["cache"]>(async () => []),
    web: vi.fn(),
    rrr: vi.fn(),
    ebay: vi.fn<SearchApi["ebay"]>(async (text) => result(text)),
  };
}
it("requests destination shipping and sorts eBay by delivered total", async () => {
  const api = {
    ...provider(),
    settings: async () => ({ shipToCountry: "TH", displayCurrency: "USD" }),
  };
  const listing = (itemId: string, price: number, shipping: number, destination: string) => ({
    itemId,
    title: itemId,
    url: `https://www.ebay.com/itm/${itemId}`,
    imageUrl: null,
    price,
    currency: "USD",
    condition: "Used",
    seller: null,
    shipping: shipping === 0 ? "Free shipping" : `${shipping} USD`,
    shippingQuote: {
      cost: shipping,
      currency: "USD",
      type: "fixed" as const,
      destination,
    },
  });
  api.ebay.mockResolvedValue({
    kind: "results",
    source: "api",
    listings: [
      listing("expensive", 100, 20, "TH"),
      listing("best", 110, 0, "TH"),
      listing("wrong-country", 50, 0, "US"),
    ],
  });
  const h = renderHook(() => useGroupedSearch("camera", [], true, api));
  await waitFor(
    () =>
      expect(h.result.current.groups.map((g) => g.id)).toEqual([
        "ebay:expensive",
        "ebay:best",
        "ebay:wrong-country",
      ]),
    { timeout: 2000 },
  );
  expect(api.ebay).toHaveBeenCalledWith(
    "camera",
    expect.objectContaining({ shipToCountry: "TH" }),
  );
  act(() => h.result.current.togglePrice());
  expect(h.result.current.groups.map((g) => g.id)).toEqual([
    "ebay:best",
    "ebay:expensive",
    "ebay:wrong-country",
  ]);
});

it("refreshes eBay shipping estimates when the destination changes", async () => {
  let current = { shipToCountry: "TH", displayCurrency: "USD" };
  const api = {
    ...provider(),
    settings: async () => current,
    updateSettings: vi.fn(async (patch: { shipToCountry?: string }) => {
      current = { ...current, ...patch };
      return current;
    }),
  };
  api.ebay.mockResolvedValue({ kind: "empty", source: "api" });
  const h = renderHook(() => useGroupedSearch("camera", [], true, api));
  await waitFor(
    () =>
      expect(api.ebay).toHaveBeenCalledWith(
        "camera",
        expect.objectContaining({ shipToCountry: "TH" }),
      ),
    { timeout: 2000 },
  );
  await act(async () =>
    h.result.current.setPreferences({
      shipToCountry: "SG",
      displayCurrency: "USD",
    }),
  );
  await waitFor(
    () =>
      expect(api.ebay).toHaveBeenCalledWith(
        "camera",
        expect.objectContaining({ shipToCountry: "SG" }),
      ),
    { timeout: 2000 },
  );
});

it("filters grouped results and clears shared search filters", async () => {
  const api = provider();
  api.ebay.mockResolvedValue({
    kind: "results",
    source: "api",
    listings: [
      {
        itemId: "used",
        title: "Used camera",
        url: "https://www.ebay.com/itm/used",
        imageUrl: null,
        price: 100,
        currency: "USD",
        condition: "Used",
        seller: null,
        shipping: null,
      },
      {
        itemId: "new",
        title: "New camera",
        url: "https://www.ebay.com/itm/new",
        imageUrl: null,
        price: 150,
        currency: "USD",
        condition: "New",
        seller: null,
        shipping: null,
      },
    ],
  });
  const h = renderHook(() => useGroupedSearch("camera", [], true, api));
  await waitFor(() => expect(h.result.current.groups).toHaveLength(2), {
    timeout: 2000,
  });
  expect(
    h.result.current.filterOptions.conditions.map((option) => option.value),
  ).toEqual(["new", "used"]);
  act(() => h.result.current.updateFilters({ condition: "new" }));
  expect(h.result.current.groups.map((g) => g.id)).toEqual(["ebay:new"]);
  expect(h.result.current.activeFilterCount).toBe(1);
  act(() =>
    h.result.current.updateFilters({
      condition: "any",
      minPrice: "200",
    }),
  );
  expect(h.result.current.groups).toEqual([]);
  expect(h.result.current.emptyMessage?.title).toBe(
    "No results match these filters",
  );
  act(() => h.result.current.clearFilters());
  expect(h.result.current.groups).toHaveLength(2);
  expect(h.result.current.activeFilterCount).toBe(0);
});

it("reuses typed results, expands only on submit, deduplicates and labels alternatives", async () => {
  const api = provider();
  const h = renderHook(
    (submit: boolean) => useGroupedSearch(q, [], submit, api),
    { initialProps: false },
  );
  await waitFor(() => expect(h.result.current.groups).toHaveLength(1), {
    timeout: 2000,
  });
  expect(api.ebay).toHaveBeenCalledTimes(1);
  h.rerender(true);
  await waitFor(() => expect(h.result.current.groups).toHaveLength(5));
  expect(api.ebay).toHaveBeenCalledTimes(4);
  expect(h.result.current.groups[2]).toMatchObject({
    item: { matchedQuery: "2017 Volvo XC90 electric rear axle drive" },
  });
  expect(api.web).not.toHaveBeenCalled();
  expect(api.rrr).not.toHaveBeenCalled();
});
it("stops after blocking and retains used results", async () => {
  const api = provider();
  api.ebay
    .mockResolvedValueOnce(result("2"))
    .mockResolvedValueOnce({ kind: "unavailable", reason: "blocked" });
  const h = renderHook(() => useGroupedSearch(q + " used only", [], true, api));
  await waitFor(() => expect(h.result.current.partial).toBe(true), {
    timeout: 2000,
  });
  expect(api.ebay).toHaveBeenCalledTimes(2);
  expect(h.result.current.groups.map((g) => g.id)).toEqual(["ebay:1"]);
});
it("discards delayed alternatives after an edit", async () => {
  const api = provider();
  const pending = Promise.withResolvers<EbaySearchResult>();
  api.ebay
    .mockResolvedValueOnce(result("2"))
    .mockReturnValueOnce(pending.promise);
  const h = renderHook(
    (text: string) => useGroupedSearch(text, [], true, api),
    { initialProps: q },
  );
  await waitFor(() => expect(api.ebay).toHaveBeenCalledTimes(2), {
    timeout: 2000,
  });
  h.rerender("");
  await act(async () => pending.resolve(result("3")));
  expect(h.result.current.groups).toEqual([]);
  expect(api.ebay).toHaveBeenCalledTimes(2);
});
it("compares five cached candidates on submit and respects manual order", async () => {
  const api = provider();
  const products = PRODUCT_CATALOG.slice(0, 7);
  const p = products[2];
  api.cache.mockImplementation(async (id) =>
    id === p.id
      ? [
          {
            productId: id,
            modelNumber: p.modelNumber,
            category: p.category,
            distributorId: "apple-us",
            url: "https://apple.com",
            price: 120,
            currency: "USD",
            stockStatus: "in_stock",
            fetchedAt: Date.now(),
          },
        ]
      : [],
  );
  const h = renderHook(
    ({ submit, rank }) =>
      useGroupedSearch(
        "cheap switch",
        products,
        submit,
        api,
        [],
        undefined,
        rank,
      ),
    { initialProps: { submit: false, rank: true } },
  );
  expect(api.cache).not.toHaveBeenCalled();
  h.rerender({ submit: true, rank: true });
  await waitFor(() => expect(h.result.current.groups[0].id).toBe(p.id));
  h.rerender({ submit: true, rank: false });
  expect(h.result.current.groups[0].id).toBe(products[0].id);
  expect(api.cache).toHaveBeenCalledTimes(5);
  expect(api.web).not.toHaveBeenCalled();
});
