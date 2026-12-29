// @vitest-environment jsdom
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Product } from "@/lib/types";
import Home from "@/app/(tabs)/index";

const state = vi.hoisted(() => ({
  push: vi.fn(),
  save: vi.fn(),
  reload: vi.fn(),
  products: [] as Product[],
  ids: [] as string[],
}));
vi.mock("react-native", () => {
  const box = ({ children }: React.PropsWithChildren) => <div>{children}</div>;
  const button = ({
    children,
    onPress,
    accessibilityLabel,
  }: React.PropsWithChildren<{
    onPress: () => void;
    accessibilityLabel?: string;
  }>) => (
    <button aria-label={accessibilityLabel} onClick={onPress}>
      {children}
    </button>
  );
  return {
    View: box,
    ScrollView: box,
    Text: box,
    TouchableOpacity: button,
    Pressable: button,
    Platform: { OS: "web" },
    useWindowDimensions: () => ({ width: 375, fontScale: 1 }),
    Image: () => null,
    RefreshControl: () => null,
  };
});
vi.mock("expo-haptics", () => ({}));
vi.mock("expo-router", () => ({
  useRouter: () => ({ push: state.push }),
  useFocusEffect: (cb: React.EffectCallback) => React.useEffect(cb, [cb]),
}));
vi.mock("@/lib/settings-provider", () => ({
  useSettings: () => ({ settings: { displayCurrency: "USD" } }),
}));
vi.mock("@/lib/storage", () => ({
  getRecentProductIds: async () => state.ids,
  getWatchlist: async () => state.products,
  addToWatchlist: state.save,
  updateProductListings: vi.fn(),
}));
vi.mock("@/lib/llm-discovery", () => ({}));
vi.mock("@/lib/manual-add", () => ({
  rediscoverProduct: async () => ({ discovered: 0 }),
}));
vi.mock("@/lib/listing-discovery", () => ({ discoverListings: vi.fn() }));
vi.mock("@/components/paywall/paywall-screen", () => ({
  PaywallScreen: () => null,
}));
vi.mock("@/hooks/use-entitlements", () => ({
  useEntitlements: () => ({ isPro: false }),
}));
vi.mock("@/lib/alert", () => ({ showAlert: vi.fn() }));
vi.mock("@/components/route-error-boundary", () => ({
  RouteErrorBoundary: () => null,
}));
vi.mock("@/hooks/use-home-data", () => ({
  useHomeData: () => ({
    watchlist: state.products,
    loaded: true,
    alerts: [],
    loadData: state.reload,
  }),
}));
vi.mock("@/hooks/use-colors", () => ({ useColors: () => ({}) }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/hooks/use-connection", () => ({
  useConnection: () => ({ status: "local" }),
}));
vi.mock("@/hooks/use-monitoring-health", () => ({
  useMonitoringHealth: () => ({ health: { status: "ok" } }),
}));
vi.mock("@/components/screen-container", () => ({
  ScreenContainer: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => null }));
vi.mock("@/components/home/home-feed", () => ({ HomeFeed: () => null }));
vi.mock("@/components/home/home-loading-skeleton", () => ({
  HomeLoadingSkeleton: () => null,
}));
vi.mock("@/components/home/home-stats", () => ({ HomeStats: () => null }));
vi.mock("@/components/home/home-watchlist-preview", () => ({
  HomeWatchlistPreview: () => null,
}));
vi.mock("@/components/alerts/notification-permission-banner", () => ({
  NotificationPermissionBanner: () => null,
}));
const product: Product = {
  id: "custom",
  name: "Desk router",
  modelNumber: "ABC123",
  brand: "Desk",
  category: "Router",
  description: "",
  isWatched: true,
  addedAt: new Date().toISOString(),
  listings: [],
};
beforeEach(() => {
  vi.clearAllMocks();
  state.save.mockResolvedValue(true);
  state.products = [];
  state.ids = [];
});
afterEach(cleanup);
it("offers catalog discovery and focused search without seeding prices or saves", () => {
  render(<Home />);
  expect(screen.getByText("For you")).toBeTruthy();
  expect(screen.queryByText(/%|\$/)).toBeNull();
  fireEvent.click(screen.getAllByText("Compare offers")[0]);
  expect(state.push).toHaveBeenCalledWith({
    pathname: "/search",
    params: { q: "CRS804-4DDQ-hRM" },
  });
  fireEvent.click(screen.getByText("Search products or model numbers"));
  expect(state.push).toHaveBeenCalledWith({
    pathname: "/search",
    params: { focus: "1" },
  });
  fireEvent.click(screen.getByText("Saved"));
  expect(screen.getByText("Add your first product")).toBeTruthy();
  expect(state.save).not.toHaveBeenCalled();
});
it("resolves recent ids, skips missing products and opens saved items", async () => {
  state.products = [product];
  state.ids = ["gone", product.id];
  render(<Home />);
  fireEvent.click(await screen.findByText("See all"));
  expect(screen.queryByText("gone")).toBeNull();
  fireEvent.click(screen.getByLabelText("View Desk router"));
  expect(state.push).toHaveBeenCalledWith("/product/custom");
  fireEvent.click(screen.getByText("Saved"));
  fireEvent.click(screen.getByLabelText("Open saved Desk router"));
  expect(state.push).toHaveBeenCalledTimes(2);
  expect(state.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Open watchlist"));
  expect(state.push).toHaveBeenCalledWith("/(tabs)/watchlist");
});
it("compares a previously viewed catalog product that is no longer saved", async () => {
  state.ids = ["mikrotik-hap-ax3"];
  render(<Home />);
  fireEvent.click(await screen.findByText("See all"));
  fireEvent.click(screen.getByLabelText("Compare MikroTik hAP ax³"));
  expect(state.push).toHaveBeenCalledWith({
    pathname: "/search",
    params: { q: "C53UiG+5HPaxD2HPaxD" },
  });
  expect(state.save).not.toHaveBeenCalled();
});
it("saves an unpriced suggestion and reloads Home", async () => {
  render(<Home />);
  fireEvent.click(screen.getAllByLabelText(/^Add .* to watchlist/)[0]);
  await waitFor(() => expect(state.reload).toHaveBeenCalled());
  expect(state.save).toHaveBeenCalledWith(
    expect.objectContaining({ listings: [], isWatched: true }),
  );
});
it("features an actual drop and links to Drops", () => {
  const now = Date.now();
  state.products = [
    {
      ...product,
      listings: [
        {
          distributorId: "a",
          productId: product.id,
          currency: "USD",
          price: 80,
          stockStatus: "in_stock",
          url: "https://example.com",
          lastChecked: new Date(now).toISOString(),
          priceHistory: [100, 80].map((price, i) => ({
            price,
            currency: "USD",
            stockStatus: "in_stock" as const,
            date: new Date(now - (1 - i) * 86400000).toISOString(),
          })),
        },
      ],
    },
  ];
  render(<Home />);
  expect(screen.getByText(/PRICE DROP.*20%/)).toBeTruthy();
  fireEvent.click(screen.getByText("Deals"));
  fireEvent.click(screen.getByText("All drops"));
  expect(state.push).toHaveBeenCalledWith("/(tabs)/drops");
});
