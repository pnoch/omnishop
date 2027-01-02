// @vitest-environment jsdom
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import React from "react";

const setKeywordSpy = vi.hoisted(() => vi.fn());
const route = vi.hoisted(() => ({ q: "", focus: "" }));
const save = vi.hoisted(() =>
  vi.fn(async () => ({ status: "added", discovered: 0 })),
);
const updateSettings = vi.hoisted(() => vi.fn(async (patch) => patch));
const push = vi.hoisted(() => vi.fn());
const trackedIds = vi.hoisted(() => new Set<string>());
const addStore = vi.hoisted(() =>
  vi.fn(async (_product: { id: string }) => true),
);
vi.mock("@/lib/add-product", () => ({ addCatalogProduct: save }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ReactGlobal = vi.hoisted(() => require("react"));

vi.mock("react-native", async () => {
  const React = await import("react");
  const strip = (s: unknown): unknown =>
    typeof s === "function" ? strip((s as any)({ pressed: false })) : s;
  const textInput = (props: any) => {
    if (props.accessibilityLabel === "Search keyword")
      setKeywordSpy(props.value);
    return React.createElement("input", {
      "aria-label": props.accessibilityLabel,
      autoFocus: props.autoFocus,
      onKeyDown: (e: { key: string }) => {
        if (e.key === "Enter") props.onSubmitEditing?.();
      },
      value: props.value ?? "",
      onChange: (e: { target: { value: string } }) =>
        props.onChangeText?.(e.target.value),
    });
  };
  return {
    useWindowDimensions: () => ({ width: 375, fontScale: 1 }),
    Image: ({ source }: { source: { uri: string } }) =>
      React.createElement("img", { src: source.uri }),
    Animated: {
      View: "div",
      Value: class {
        interpolate() {
          return "transparent";
        }
        setValue() {}
      },
    },
    Platform: { OS: "ios", select: (o: any) => o.ios },
    Keyboard: { dismiss: vi.fn() },
    ActivityIndicator: () => React.createElement("div"),
    FlatList: ({
      data,
      renderItem,
      ListHeaderComponent,
      ListEmptyComponent,
      ListFooterComponent,
    }: any) => {
      const asNode = (v: any) => {
        if (v == null || v === false) return null;
        if (typeof v === "function") return React.createElement(v);
        if (React.isValidElement(v)) return v;
        return null;
      };
      return React.createElement(
        "div",
        null,
        asNode(ListHeaderComponent),
        (data ?? []).map((item: unknown, i: number) =>
          React.createElement(
            React.Fragment,
            { key: i },
            renderItem({ item, index: i }),
          ),
        ),
        !data.length && asNode(ListEmptyComponent),
        asNode(ListFooterComponent),
      );
    },
    Modal: ({ children, visible }: any) =>
      visible ? React.createElement("div", null, children) : null,
    ScrollView: ({ children }: any) =>
      React.createElement("div", null, children),
    View: ({ children, accessibilityLabel }: any) =>
      React.createElement(
        "div",
        { "aria-label": accessibilityLabel },
        children,
      ),
    Text: ({ children }: any) => React.createElement("span", null, children),
    Pressable: ({ children, onPress, accessibilityLabel, ...r }: any) =>
      React.createElement(
        "button",
        {
          disabled: r.disabled,
          "aria-label": accessibilityLabel,
          onClick: onPress,
          style: strip(r.style),
        },
        children,
      ),
    TouchableOpacity: ({ children, onPress, accessibilityLabel, ...r }: any) =>
      React.createElement(
        "button",
        {
          disabled: r.disabled,
          "aria-label": accessibilityLabel,
          onClick: onPress,
          style: strip(r.style),
        },
        children,
      ),
    TextInput: textInput,
  };
});
vi.mock("react-native-webview", () => ({
  WebView: () => React.createElement("div"),
}));
vi.mock("expo-haptics", () => ({
  impactAsync: vi.fn(),
  notificationAsync: vi.fn(),
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success" },
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaView: ({ children }: any) =>
    React.createElement("div", null, children),
}));
vi.mock("expo-linking", () => ({ openURL: vi.fn(async () => {}) }));
vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => null }));
vi.mock("@/components/screen-container", () => ({
  ScreenContainer: ({ children }: any) =>
    React.createElement("div", null, children),
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    background: "#fff",
    surface: "#fff",
    foreground: "#111",
    muted: "#888",
    border: "#ddd",
    primary: "#0F52BA",
    success: "#0a0",
    warning: "#F59E0B",
    error: "#f00",
    card: "#fff",
    tint: "#0F52BA",
  }),
}));
vi.mock("expo-router", () => ({
  useRouter: () => ({ push, back: vi.fn() }),
  useFocusEffect: (cb: () => void | (() => void)) =>
    ReactGlobal.useEffect(cb, [cb]),
  useLocalSearchParams: () => route,
}));
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: null, isAuthenticated: false }),
}));
vi.mock("@/hooks/use-entitlements", () => ({
  useEntitlements: () => ({ isPro: false }),
}));
vi.mock("@/hooks/use-search-data", () => ({
  useSearchData: () => ({
    watchlist: [],
    trackedIds,
    tagDefinitions: {},
    selectedTagIds: [],
    setSelectedTagIds: vi.fn(),
    tagMatchMode: "any",
    setTagMatchMode: vi.fn(),
    loadData: () => {
      for (const [product] of addStore.mock.calls) trackedIds.add(product.id);
    },
  }),
}));
vi.mock("@/components/ui/toast", () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));
vi.mock("@/lib/alert", () => ({ showAlert: vi.fn() }));
vi.mock("@/lib/navigation", () => ({ goBackOrHome: vi.fn() }));
vi.mock("@/lib/storage", () => ({
  getRecentSearches: async () => [],
  recordSearch: async (q: string) => [q],
  clearRecentSearches: async () => {},
  getSavedSearches: async () => [],
  saveSearch: async () => [],
  removeSavedSearch: async () => [],
  getSavedSearchSnapshot: async () => null,
  saveSavedSearchSnapshot: async () => null,
  removeSavedSearchSnapshot: async () => {},
  getComparisonItems: async () => [],
  addComparisonItem: async () => [],
  removeComparisonItem: async () => [],
  clearComparisonItems: async () => [],
  getWatchlist: async () => [],
  getSettings: async () => ({ displayCurrency: "USD" }),
  updateSettings,
  addToWatchlist: addStore,
  getDiscoveredProducts: async () => [],
  updateProductListings: async () => {},
}));
vi.mock("@/lib/search-preview", () => ({
  searchCatalog: () => [],
  sortPreviewByStock: (p: unknown[]) => p,
  PREVIEW_LIMIT: 8,
}));
vi.mock("@/lib/watchlist-org", () => ({
  countTagMatches: () => ({}),
  filterWatchlist: () => [],
}));
vi.mock("@/hooks/use-reduce-motion", () => ({ useReduceMotion: () => true }));
vi.mock("@/components/search/product-image", () => ({
  ProductImage: () => null,
}));
vi.mock("@/lib/shopping-photos", () => ({
  shoppingPhoto: () => "data:image/png;base64,AA==",
}));
vi.mock("@/components/home/trending-section", () => ({
  // Distinguishes the browse section (no query) from the search-results
  // "Trending matches" section (query present).
  TrendingSection: ({ query = "" }: { query?: string }) =>
    React.createElement(
      "div",
      null,
      query ? `TRENDING_MATCHES:${query}` : "TRENDING_SECTION",
    ),
}));
vi.mock("@/components/home/available-section", () => ({
  AvailableSection: () => React.createElement("div", null, "AVAILABLE_SECTION"),
}));
vi.mock("@/components/marketplace/facebook-search-sheet", () => ({
  FacebookSearchSheet: ({ visible, initialQuery }: any) => {
    setKeywordSpy(visible ? initialQuery : "HIDDEN");
    return React.createElement(
      "div",
      { "data-visible": String(visible) },
      `FB_SHEET:${initialQuery}`,
    );
  },
}));
vi.mock("@/components/search/facebook-results-section", () => ({
  FacebookResultsSection: ({ query }: any) =>
    React.createElement("div", null, `FB_RESULTS:${query}`),
}));
vi.mock("@/components/search/ebay-results-section", () => ({
  EbayResultsSection: ({ query }: { query: string }) =>
    React.createElement("div", null, `EBAY_RESULTS:${query}`),
}));
vi.mock("@/components/search/recent-searches", () => ({
  RecentSearches: () => React.createElement("div"),
}));
vi.mock("@/components/search/search-empty-state", () => ({
  SearchEmptyState: () => React.createElement("div", null, "EMPTY_STATE"),
}));
vi.mock("@/components/tag-filter-row", () => ({
  TagFilterRow: () => React.createElement("div"),
}));
vi.mock("@/components/tag-picker-sheet", () => ({
  TagPickerSheet: () => React.createElement("div"),
}));
vi.mock("@/components/search/bulk-import-modal", () => ({
  BulkImportModal: () => React.createElement("div"),
}));
vi.mock("@/components/search/manual-add-sheet", () => ({
  ManualAddSheet: ({ initialText }: any) =>
    React.createElement("div", null, `MANUAL_SHEET:${initialText}`),
}));
vi.mock("@/components/paywall/paywall-screen", () => ({
  PaywallScreen: () => React.createElement("div"),
}));
vi.mock("@shared/catalog", () => ({
  PRODUCT_CATALOG: [],
  searchCatalog: (q: string) =>
    ["SW1", "SW2", "SW3"]
      .filter((model) => q === "switch" || model === q)
      .map((modelNumber) => ({
        id: modelNumber,
        modelNumber,
        name: `Acme ${modelNumber}`,
        brand: "Acme",
        category: "Switch",
      })),
  getAllCategories: () => [],
  getAllBrands: () => [],
  SEARCH_OPTIONS: {},
}));
vi.mock("@/lib/discover", () => ({ discoverProduct: vi.fn() }));
vi.mock("@/lib/manual-add", () => ({
  manualAddProduct: vi.fn(),
  DISCOVER_TIMEOUT_MS: 1000,
}));
vi.mock("@/lib/server-product-parse", () => ({ fetchParsedProduct: vi.fn() }));
const webFetch = vi.hoisted(() => vi.fn());
const ebayFetch = vi.hoisted(() =>
  vi.fn(async (query: string) => ({
    kind: "results",
    source: "api",
    listings: [
      {
        title: `EBAY_RESULTS:${query}`,
        itemId: "123",
        condition: "Used",
        url: "https://www.ebay.com/itm/123",
        currency: "USD",
        price: 12,
      },
    ],
  })),
);
const cache = vi.hoisted(() =>
  vi.fn(async (id: string) =>
    ["in_stock", "out_of_stock"].map((stockStatus, i) => ({
      stockStatus,
      productId: id,
      modelNumber: id,
      distributorId: i ? "apple-us" : "getic-gr",
      url: `https://example.org/${i}`,
      price: 100,
      currency: "USD",
      fetchedAt: Date.now(),
    })),
  ),
);
vi.mock("@/lib/price-source", () => ({ fetchCachedOffers: cache }));
vi.mock("@/lib/server-marketplace", () => ({
  fetchStoreLinks: async () => [
    {
      title: "Aiden Coffee Maker",
      url: "https://fellowproducts.com/products/aiden",
      host: "fellowproducts.com",
      store: {
        trackingKey: "retail-fellowproducts-coffee-maker-1234567890123",
        fetchedAt: Date.now(),
        available: true,
        usd: { min: 399.95, max: 399.95 },
      },
    },
  ],
  fetchStoreOptions: async () => ({
    fetchedAt: Date.now(),
    variants: [
      {
        id: "555000111222333",
        title: "Matte Black",
        sku: "AIDEN-BLK",
        price: 379.95,
        available: true,
      },
      {
        id: "666000111222333",
        title: "Stainless",
        sku: "AIDEN-SS",
        price: 419.95,
        available: false,
      },
    ],
  }),
  fetchMarketplaceResolution: vi.fn(),
  fetchWebDiscovery: webFetch,
  fetchEbaySearch: ebayFetch,
  fetchRrrSearch: async () => ({ kind: "unavailable", reason: "blocked" }),
}));
vi.mock("@/lib/marketplace", () => ({
  buildMarketplaceProduct: vi.fn(),
  parseManualPrice: () => 1,
  isMarketplaceKey: () => false,
}));
vi.mock("@/shared/marketplace-url", () => ({
  isFacebookInput: () => false,
  isLazadaInput: () => false,
  isShopeeInput: () => false,
  isEbayInput: () => false,
  isMarketplaceInput: () => false,
}));
vi.mock("@/lib/entitlements", () => ({
  getEntitlementProvider: () => null,
}));
vi.mock("@/lib/telemetry", () => ({ track: vi.fn() }));
vi.mock("@/lib/recent-searches", () => ({
  getRecentSearches: async () => [],
  recordSearch: async (q: string) => [q],
  clearRecentSearches: async () => {},
}));

import DiscoverScreen from "@/app/(tabs)/discover";
import SearchScreen from "@/app/search";

describe("Discover search integration", () => {
  it("opens a focused exact model, loads sellers on tap and retains comparison across settings changes", async () => {
    route.q = "SW1";
    route.focus = "1";
    render(<SearchScreen />);
    expect(document.activeElement).toBe(screen.getByDisplayValue("SW1"));
    expect(screen.getByText("1 model")).toBeTruthy();
    expect(cache).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText("Compare offers for SW1"));
    expect(await screen.findByText("1 seller")).toBeTruthy();
    expect(screen.getAllByText("Before shipping")).toHaveLength(2);
    fireEvent.click(screen.getByLabelText("Ship to: Choose country"));
    fireEvent.click(screen.getByText("Thailand"));
    await screen.findByLabelText("Ship to: Thailand");
    fireEvent.click(screen.getByLabelText("Display currency: USD"));
    fireEvent.click(screen.getByLabelText("Use EUR"));
    await screen.findByLabelText("Display currency: EUR");
    expect(updateSettings).toHaveBeenLastCalledWith({
      shipToCountry: "TH",
      displayCurrency: "EUR",
    });
    expect(screen.getByLabelText("Hide offers for SW1")).toBeTruthy();
    expect(cache).toHaveBeenCalledTimes(1);
  });
  it("packs two models per phone row, leaving comparisons and marketplace offers outside the grid", async () => {
    route.q = "switch";
    trackedIds.add("SW2");
    render(<DiscoverScreen />);
    const rows = screen.getAllByLabelText("Catalog row");
    expect(rows.map((row) => row.querySelectorAll("img").length)).toEqual([
      2, 1,
    ]);
    fireEvent.click(screen.getByLabelText("Compare offers for SW1"));
    const comparison = await screen.findByText("1 seller");
    const marketplace = await screen.findByText("EBAY_RESULTS:switch");
    expect(
      rows.some((row) => row.contains(comparison) || row.contains(marketplace)),
    ).toBe(false);
    fireEvent.click(screen.getByLabelText("Open saved Acme SW2"));
    expect(push).toHaveBeenCalledWith("/product/SW2");
    fireEvent.click(screen.getByLabelText("Add Acme SW1 to watchlist"));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ id: "SW1" }),
        { isPro: false, tags: [] },
      ),
    );
  });
  it("shows direct store listings with currency and shipping caveat", async () => {
    render(<DiscoverScreen />);
    const input = screen.getByLabelText("Catalog search");
    fireEvent.change(input, {
      target: { value: "coffee maker under USD 100" },
    });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(
      await screen.findByLabelText("Aiden Coffee Maker, fellowproducts.com"),
    ).toBeTruthy();
    expect(screen.getByText(/399\.95 USD/)).toBeTruthy();
    expect(screen.getByText(/Includes items over budget/)).toBeTruthy();
    expect(screen.getByText(/Shipping unknown/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Track price Aiden Coffee Maker"));
    const open = await screen.findByLabelText("Open saved Aiden Coffee Maker");
    expect(addStore).toHaveBeenCalledWith(
      expect.objectContaining({
        listings: [expect.objectContaining({ price: 399.95, currency: "USD" })],
      }),
    );
    expect(cache).not.toHaveBeenCalled();
    fireEvent.click(open);
    expect(push).toHaveBeenCalledWith(
      `/product/${addStore.mock.calls[0][0].id}`,
    );
    expect(addStore).toHaveBeenCalledTimes(1);
  });
  it("adds a seller shipping quote from a mobile store card", async () => {
    render(<SearchScreen />);
    fireEvent.click(screen.getByLabelText("Ship to: Choose country"));
    fireEvent.click(screen.getByText("Thailand"));
    await screen.findByLabelText("Ship to: Thailand");
    const input = screen.getByLabelText("Catalog search");
    fireEvent.change(input, { target: { value: "coffee maker" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.click(
      await screen.findByLabelText(
        "Add shipping quote for Aiden Coffee Maker to TH",
      ),
    );
    fireEvent.change(
      screen.getByLabelText("Seller shipping for fellowproducts.com to TH"),
      { target: { value: "20" } },
    );
    fireEvent.click(
      screen.getByLabelText(
        "Save shipping quote for Aiden Coffee Maker to TH",
      ),
    );
    const key = JSON.stringify([
      "TH",
      "USD",
      "retail-fellowproducts-coffee-maker-1234567890123",
    ]);
    await waitFor(() =>
      expect(updateSettings).toHaveBeenLastCalledWith({
        parcelEstimates: {
          [key]: {
            weight: "",
            quotes: {},
            sellerQuotes: { "retail-fellowproducts:TH": "20" },
          },
        },
      }),
    );
    expect(await screen.findByText(/Est\..*to TH/)).toBeTruthy();
  });
  it("selects and tracks an exact retailer variant with its own price and link", async () => {
    render(<DiscoverScreen />);
    const input = screen.getByLabelText("Catalog search");
    fireEvent.change(input, { target: { value: "coffee maker" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.click(
      await screen.findByLabelText("Choose variant for Aiden Coffee Maker"),
    );
    expect(
      await screen.findByLabelText("Hide variants for Aiden Coffee Maker"),
    ).toBeTruthy();
    const black = await screen.findByLabelText(
      "Select variant Matte Black, $379.95 USD, in stock",
    );
    fireEvent.click(black);
    expect(
      await screen.findByLabelText(
        "Selected variant Matte Black, $379.95 USD, in stock",
      ),
    ).toBeTruthy();
    expect(screen.getByText("$379.95 USD")).toBeTruthy();
    fireEvent.click(
      screen.getByLabelText("Hide variants for Aiden Coffee Maker"),
    );
    expect(screen.getByText(/Exact variant: Matte Black/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Track price Aiden Coffee Maker"));
    await waitFor(() =>
      expect(addStore).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "retail-fellowproducts-coffee-maker-1234567890123-v555000111222333",
          name: "Aiden Coffee Maker – Matte Black",
          retailVariant: {
            id: "555000111222333",
            title: "Matte Black",
            sku: "AIDEN-BLK",
          },
          listings: [
            expect.objectContaining({
              price: 379.95,
              stockStatus: "in_stock",
              url: "https://fellowproducts.com/products/aiden?variant=555000111222333",
            }),
          ],
        }),
      ),
    );
  });
  it("shows the wording and condition for a refurbished alternative", async () => {
    ebayFetch
      .mockResolvedValueOnce({ kind: "empty", source: "api", listings: [] })
      .mockResolvedValueOnce({
        kind: "results",
        source: "api",
        listings: [
          {
            title: "Rear motor",
            itemId: "234",
            condition: "Seller refurbished",
            url: "https://www.ebay.com/itm/234",
            currency: "USD",
            price: 400,
          },
        ],
      });
    render(<DiscoverScreen />);
    const input = screen.getByLabelText("Catalog search");
    fireEvent.change(input, { target: { value: "2017 Volvo XC90 ERAD" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(
      await screen.findByText(
        /Matched: 2017 Volvo XC90 electric rear axle drive/,
        {},
        { timeout: 2500 },
      ),
    ).toBeTruthy();
    expect(screen.getByText(/Seller refurbished/)).toBeTruthy();
    expect(
      screen.getByText(/RRR live search accepts exact OEM part numbers/),
    ).toBeTruthy();
    expect(screen.getAllByLabelText("Open RRR by vehicle").length).toBeGreaterThan(
      0,
    );
  });
  it("keeps vehicle search editable and offers retry for a blocked code search", async () => {
    render(<DiscoverScreen />);
    const input = screen.getByLabelText("Catalog search");
    fireEvent.change(input, {
      target: { value: "2017 Volvo XC90 ERAD, used, delivered to Thailand" },
    });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText(/Fitment unverified/)).toBeTruthy();
    expect(screen.getByLabelText("Catalog search")).toBe(input);
    expect(webFetch).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "36011726" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByLabelText("Retry RRR search")).toBeTruthy();
    expect(await screen.findByText("EBAY_RESULTS:36011726")).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Track eBay listing/));
    expect(
      screen.getByText("MANUAL_SHEET:https://www.ebay.com/itm/123"),
    ).toBeTruthy();
  });
  it("only runs web discovery on request and clears links after edits", async () => {
    webFetch.mockResolvedValueOnce({
      kind: "results",
      links: [
        {
          host: "store.example.com",
          title: "Camera lens",
          url: "https://store.example.com/lens",
        },
      ],
    });
    render(<DiscoverScreen />);
    const input = screen.getByLabelText("Catalog search");
    fireEvent.change(input, { target: { value: "camera lens under $300" } });
    expect(webFetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText("Search the web with Brave"));
    expect(await screen.findByText("Camera lens")).toBeTruthy();
    expect(webFetch).toHaveBeenCalledWith("camera lens under $300");
    fireEvent.change(input, { target: { value: "another product" } });
    expect(screen.queryByText("Camera lens")).toBeNull();
    webFetch.mockResolvedValueOnce({ kind: "disabled" });
    fireEvent.click(screen.getByLabelText("Search the web with Brave"));
    expect(await screen.findByLabelText("Open Google Shopping")).toBeTruthy();
    fireEvent.change(input, { target: { value: "https://example.org/" } });
    expect(screen.queryByLabelText("Search the web with Brave")).toBeNull();
  });
  beforeEach(() => {
    addStore.mockClear();
    trackedIds.clear();
    route.q = "";
    route.focus = "";
    cache.mockClear();
    setKeywordSpy.mockClear();
  });
  afterEach(() => cleanup());

  it("typing a query shows marketplace results and hides the browse sections", async () => {
    render(<DiscoverScreen />);
    const input = screen.getByLabelText("Catalog search");
    fireEvent.change(input, { target: { value: "rtx5090" } });

    await waitFor(() => {
      expect(screen.getByText("FB_RESULTS:rtx5090")).toBeTruthy();
      expect(screen.getByText("EBAY_RESULTS:rtx5090")).toBeTruthy();
    });
    // Browse Trending/Available hide; Trending reappears as "Trending matches".
    expect(screen.queryByText("TRENDING_SECTION")).toBeNull();
    expect(screen.queryByText("AVAILABLE_SECTION")).toBeNull();
    expect(screen.getByText("TRENDING_MATCHES:rtx5090")).toBeTruthy();
  });

  it("search shows no facebook entry card; results come only when connected", () => {
    render(<DiscoverScreen />);
    expect(screen.queryByLabelText("Search Facebook Marketplace")).toBeNull();
    expect(screen.getByText("TRENDING_SECTION")).toBeTruthy();
    expect(screen.getByText("AVAILABLE_SECTION")).toBeTruthy();
  });

  it("shows browse sections only when the query is empty", () => {
    render(<DiscoverScreen />);
    expect(screen.getByText("TRENDING_SECTION")).toBeTruthy();
    expect(screen.getByText("AVAILABLE_SECTION")).toBeTruthy();
  });
});
