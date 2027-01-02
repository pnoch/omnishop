// @vitest-environment jsdom
import { renderHook, act, waitFor, cleanup } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { useGroupedSearch } from "../hooks/use-grouped-search";
import type { SearchOffer } from "../shared/web-discovery";
import { PRODUCT_CATALOG } from "../shared/src/catalog";
import { SAMPLE_LISTINGS } from "../lib/sample-data";
import type { AppSettings } from "../lib/types";
import { storeSummary } from "../lib/search-offers";
afterEach(cleanup);
it("removes ordinary offers immediately when the same text becomes an OEM query", async () => {
  const api = {
    cache: vi.fn(),
    settings: async () => ({}),
    web: vi.fn(),
    rrr: vi.fn(async () => ({
      kind: "empty" as const,
      source: "browser" as const,
    })),
    ebay: vi.fn(async () => ({
      kind: "results" as const,
      source: "api" as const,
      listings: [
        {
          itemId: "1",
          url: "https://www.ebay.com/itm/1",
          title: "New part",
          condition: "New",
          currency: "USD",
          price: 1,
          imageUrl: null,
          seller: null,
          shipping: null,
        },
      ],
    })),
  };
  const { result, rerender } = renderHook(
    (manual: boolean) =>
      useGroupedSearch(
        "AB123",
        [],
        manual,
        api,
        [],
        manual
          ? { mode: "oem", values: { "OEM part number": "AB123" } }
          : undefined,
      ),
    { initialProps: false },
  );
  await waitFor(() => expect(result.current.groups).toHaveLength(1), {
    timeout: 2500,
  });
  rerender(true);
  expect(result.current.groups).toEqual([]);
});
it("keeps a fresh Winncom storefront quote after saving", () => {
  const product = PRODUCT_CATALOG[0];
  const api = {
    cache: vi.fn(),
    settings: async () => ({}),
    web: vi.fn(),
    ebay: vi.fn(),
    rrr: vi.fn(),
  };
  const now = new Date().toISOString();
  const { result } = renderHook(() =>
    useGroupedSearch(product.modelNumber, [product], false, api, [
      {
        ...product,
        addedAt: now,
        isWatched: true,
        listings: [
          {
            ...SAMPLE_LISTINGS[product.id][0],
            productId: product.id,
            distributorId: "winncom-us",
            currency: "USD",
            price: 199,
            stockStatus: "in_stock",
            lastChecked: now,
            url: "https://store.winncom.com/product",
          },
        ],
      },
    ]),
  );
  expect(result.current.groups[0].offers).toHaveLength(1);
});
it("never promotes watchlist preview prices as recent distributor checks", () => {
  const product = PRODUCT_CATALOG[0];
  const api = {
    cache: vi.fn(),
    settings: async () => ({}),
    web: vi.fn(),
    ebay: vi.fn(),
    rrr: vi.fn(),
  };
  const { result } = renderHook(() =>
    useGroupedSearch(product.modelNumber, [product], false, api, [
      {
        ...product,
        addedAt: new Date().toISOString(),
        isWatched: true,
        listings: SAMPLE_LISTINGS[product.id],
      },
    ]),
  );
  expect(result.current.groups[0].offers).toEqual([]);
});
it("loads once per expanded catalog product and discards old responses", async () => {
  const product = PRODUCT_CATALOG[0];
  const deferred = Promise.withResolvers<SearchOffer[]>();
  const api = {
    cache: vi.fn(() => deferred.promise),
    settings: async () => ({}),
    web: vi.fn(),
    ebay: vi.fn(),
    rrr: vi.fn(),
  };
  const { result, rerender } = renderHook(
    (q: string) => useGroupedSearch(q, [product], false, api),
    { initialProps: "first" },
  );
  expect(api.cache).not.toHaveBeenCalled();
  for (let n = 0; n < 3; n++) act(() => result.current.expand(product.id));
  expect(api.cache).toHaveBeenCalledTimes(1);
  rerender("second");
  rerender("first");
  await act(async () =>
    deferred.resolve([
      {
        price: 200,
        currency: "USD",
        stockStatus: "in_stock",
        distributorId: "apple-us",
        productId: product.id,
        modelNumber: product.modelNumber,
        category: product.category,
        url: "https://apple.com",
        fetchedAt: Date.now(),
      },
    ]),
  );
  expect(result.current.groups[0].offers).toEqual([]);
  expect(api.web).not.toHaveBeenCalled();
});
it("only requests RRR after OEM submission and keeps quotes through expansion", async () => {
  const api = {
    cache: vi.fn(),
    settings: async () => ({}),
    web: vi.fn(),
    ebay: vi.fn(),
    rrr: vi.fn(async () => ({
      kind: "empty" as const,
      source: "browser" as const,
    })),
  };
  const { result, rerender } = renderHook(
    (submitted: boolean) => useGroupedSearch("36011726", [], submitted, api),
    { initialProps: false },
  );
  expect(api.rrr).not.toHaveBeenCalled();
  rerender(true);
  await waitFor(() => expect(api.rrr).toHaveBeenCalledTimes(1));
  act(() => result.current.quote("a", "12"));
  act(() => result.current.expand("rrr:a"));
  act(() => result.current.expand("rrr:a"));
  expect(result.current.costs.a).toBe("12");
});
it("saves seller shipping quotes for the selected destination", async () => {
  let current: Partial<AppSettings> = {
    shipToCountry: "TH",
    displayCurrency: "USD",
    parcelEstimates: {},
  };
  const updateSettings = vi.fn(async (patch: Partial<AppSettings>) => {
    current = { ...current, ...patch };
    return current;
  });
  const api = {
    cache: vi.fn(),
    settings: async () => current,
    updateSettings,
    web: vi.fn(),
    ebay: vi.fn(async () => ({
      kind: "empty" as const,
      source: "api" as const,
    })),
    rrr: vi.fn(),
    stores: vi.fn(async () => [
      {
        title: "USB-C Cable",
        host: "www.baseus.com",
        url: "https://www.baseus.com/products/cable",
        store: {
          trackingKey: "retail-baseus-usb-c-cable-1",
          available: true,
          price: { min: 9.99, max: 9.99, currency: "USD" },
          fetchedAt: Date.now(),
        },
      },
    ]),
  };
  const { result } = renderHook(() =>
    useGroupedSearch("USB-C cable", [], true, api),
  );
  await waitFor(() => expect(result.current.groups).toHaveLength(1));
  await waitFor(() => expect(result.current.home.shipToCountry).toBe("TH"));
  await act(async () => {
    await result.current.setSellerQuote(
      "retail-baseus-usb-c-cable-1",
      "retail-baseus",
      "20",
    );
  });
  const key = JSON.stringify(["TH", "USD", "retail-baseus-usb-c-cable-1"]);
  expect(updateSettings).toHaveBeenLastCalledWith({
    parcelEstimates: {
      [key]: {
        weight: "",
        quotes: {},
        sellerQuotes: { "retail-baseus:TH": "20" },
      },
    },
  });
  expect(
    result.current.home.parcelEstimates?.[key]?.sellerQuotes?.[
      "retail-baseus:TH"
    ],
  ).toBe("20");
  await act(async () => {
    await result.current.setSellerQuote(
      "retail-baseus-usb-c-cable-1",
      "retail-baseus",
      "20",
      0.25,
    );
  });
  expect(result.current.home.parcelEstimates?.[key]?.weight).toBe("0.25");
  await act(async () => {
    await result.current.setSellerQuote(
      "retail-baseus-usb-c-cable-1",
      "retail-baseus",
      "22",
      1.5,
    );
  });
  expect(result.current.home.parcelEstimates?.[key]?.weight).toBe("0.25");
  expect(
    result.current.home.parcelEstimates?.[key]?.sellerQuotes?.[
      "retail-baseus:TH"
    ],
  ).toBe("22");
  const link = result.current.groups[0];
  if (link?.kind !== "link" || !link.item.store) throw Error("missing link");
  const summary = storeSummary(
    link.item.store,
    "",
    false,
    result.current.home,
  );
  expect(summary.detail).toContain("Est.");
  expect(summary.detail).toContain("to TH");
  expect(summary.detail).toContain("31.99");
  expect(summary.shippingState).toBe("quoted");
  await act(async () => {
    await result.current.setPreferences({
      shipToCountry: "SG",
      displayCurrency: "USD",
    });
  });
  const sgKey = JSON.stringify([
    "SG",
    "USD",
    "retail-baseus-usb-c-cable-1",
  ]);
  await act(async () => {
    await result.current.setSellerQuote(
      "retail-baseus-usb-c-cable-1",
      "retail-baseus",
      "30",
    );
  });
  expect(
    result.current.home.parcelEstimates?.[sgKey]?.sellerQuotes?.[
      "retail-baseus:SG"
    ],
  ).toBe("30");
  expect(
    result.current.home.parcelEstimates?.[key]?.sellerQuotes?.[
      "retail-baseus:TH"
    ],
  ).toBe("22");
  act(() => result.current.quote("a", "12"));
});
it("keeps RRR delivery quotes separate when the destination changes", async () => {
  const api = {
    cache: vi.fn(),
    settings: async () => ({ shipToCountry: "TH" }),
    updateSettings: vi.fn(async (patch: Partial<AppSettings>) => patch),
    web: vi.fn(),
    ebay: vi.fn(),
    rrr: vi.fn(async () => ({
      kind: "empty" as const,
      source: "browser" as const,
    })),
  };
  const { result } = renderHook(() =>
    useGroupedSearch("36011726", [], true, api),
  );
  await waitFor(() => expect(result.current.home.shipToCountry).toBe("TH"));
  act(() => result.current.quote("a", "12"));
  expect(result.current.costs["a@TH"]).toBe("12");
  await act(async () => {
    await result.current.setPreferences({
      shipToCountry: "SG",
      displayCurrency: "USD",
    });
  });
  expect(result.current.home.shipToCountry).toBe("SG");
  expect(result.current.costs["a@SG"]).toBeUndefined();
  act(() => result.current.quote("a", "30"));
  expect(result.current.costs["a@TH"]).toBe("12");
  expect(result.current.costs["a@SG"]).toBe("30");
});
