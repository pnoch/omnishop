import { describe, expect, it, vi } from "vitest";
import { evaluateWatchlistDropRule } from "../src/lib/watchlist-drop-alert";
import type { Product } from "../../lib/types";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

function product(): Product {
  return {
    id: "p1",
    name: "Test Router",
    modelNumber: "TEST-1",
    brand: "Test",
    category: "Networking",
    description: "Test product",
    addedAt: new Date(NOW - 10 * DAY).toISOString(),
    isWatched: true,
    listings: [
      {
        distributorId: "d1",
        productId: "p1",
        price: 85,
        currency: "USD",
        stockStatus: "in_stock",
        url: "https://example.com/p",
        lastChecked: new Date(NOW).toISOString(),
        priceHistory: [
          {
            date: new Date(NOW - DAY).toISOString(),
            price: 100,
            currency: "USD",
            stockStatus: "in_stock",
          },
          {
            date: new Date(NOW).toISOString(),
            price: 85,
            currency: "USD",
            stockStatus: "in_stock",
          },
        ],
      },
    ],
  };
}

function storage(overrides: Record<string, unknown> = {}) {
  return {
    getSettings: vi.fn(async () => ({
      notificationsEnabled: true,
      priceAlerts: true,
      displayCurrency: "USD",
      watchlistDropRule: { enabled: true, percent: 10, windowHours: 24 as const },
    })),
    getWatchlist: vi.fn(async () => [product()]),
    claimNotificationEvent: vi.fn(async () => true),
    ...overrides,
  };
}

describe("desktop watchlist drop rule", () => {
  it("notifies once for a qualifying drop", async () => {
    const s = storage();
    const notify = vi.fn(async () => true);
    const result = await evaluateWatchlistDropRule(s, notify, NOW);
    expect(result).toEqual({ attempted: 1, notified: 1, skipped: 0 });
    expect(notify).toHaveBeenCalledWith(
      "Watchlist Drop Alert",
      expect.stringContaining("15% in 24 hours"),
      "/product/p1",
    );
  });

  it("skips a drop another runner already claimed", async () => {
    const s = storage({ claimNotificationEvent: vi.fn(async () => false) });
    const notify = vi.fn(async () => true);
    const result = await evaluateWatchlistDropRule(s, notify, NOW);
    expect(result).toEqual({ attempted: 1, notified: 0, skipped: 1 });
    expect(notify).not.toHaveBeenCalled();
  });

  it("does nothing when the rule, notifications, or price alerts are off", async () => {
    for (const settings of [
      { watchlistDropRule: { enabled: false, percent: 10, windowHours: 24 } },
      { watchlistDropRule: undefined },
      { notificationsEnabled: false },
      { priceAlerts: false },
    ]) {
      const s = storage({
        getSettings: vi.fn(async () => ({
          notificationsEnabled: true,
          priceAlerts: true,
          displayCurrency: "USD",
          watchlistDropRule: { enabled: true, percent: 10, windowHours: 24 },
          ...settings,
        })),
      });
      const notify = vi.fn(async () => true);
      expect(await evaluateWatchlistDropRule(s, notify, NOW)).toEqual({
        attempted: 0,
        notified: 0,
        skipped: 0,
      });
      expect(notify).not.toHaveBeenCalled();
    }
  });

  it("counts a failed notification without claiming twice", async () => {
    const s = storage();
    const notify = vi.fn(async () => false);
    const result = await evaluateWatchlistDropRule(s, notify, NOW);
    expect(result).toEqual({ attempted: 1, notified: 0, skipped: 0 });
    expect(s.claimNotificationEvent).toHaveBeenCalledTimes(1);
  });
});
