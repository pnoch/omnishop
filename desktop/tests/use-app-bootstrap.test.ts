import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useAppBootstrap } from "../src/hooks/use-app-bootstrap";
import { onPricesChecked } from "../src/background";
import { storage } from "../src/storage";
import { evaluateBasketAlert } from "../src/lib/basket-alert";
import { evaluateWatchlistDropRule } from "../src/lib/watchlist-drop-alert";

vi.mock("../src/background", () => ({
  onPricesChecked: vi.fn(async () => () => {}),
  onPriceDropsTriggered: async () => () => {},
  startPricePoller: vi.fn(),
}));
vi.mock("../src/lib/launch", () => ({ runLaunchSequence: vi.fn() }));
vi.mock("../src/lib/health-probe", () => ({
  runHealthProbeIfDue: vi.fn(),
  recordHealthFromPriceCheck: vi.fn(),
}));
vi.mock("../../lib/web-notifications", () => ({ setupWebNotifications: vi.fn() }));
vi.mock("../../lib/manual-add", () => ({ rediscoverMissingListings: vi.fn() }));
vi.mock("../../lib/listing-discovery", () => ({ discoverListings: vi.fn() }));
vi.mock("../../lib/restock", () => ({ checkRestocks: vi.fn() }));
vi.mock("../src/storage", () => ({
  storage: {
    setOnChange: vi.fn(),
    getSettings: async () => ({ digestFrequency: "off" }),
    getPriceDigestSnapshot: vi.fn(),
  },
}));
vi.mock("../src/lib/basket-alert", () => ({ evaluateBasketAlert: vi.fn() }));
vi.mock("../src/lib/watchlist-drop-alert", () => ({ evaluateWatchlistDropRule: vi.fn() }));

it("checks basket and watchlist drops after a price check with digests off", async () => {
  const { unmount } = renderHook(() => useAppBootstrap({ isAuthenticated: false }));
  const [pricesChecked] = vi.mocked(onPricesChecked).mock.calls[0];
  await pricesChecked([]);
  unmount();

  expect(storage.getPriceDigestSnapshot).not.toHaveBeenCalled();
  expect.soft(evaluateBasketAlert).toHaveBeenCalledOnce();
  expect.soft(evaluateWatchlistDropRule).toHaveBeenCalledOnce();
});
