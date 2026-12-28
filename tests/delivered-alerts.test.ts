import { describe, expect, it, vi } from "vitest";
import { evaluateDeliveredAlerts } from "../lib/delivered-alerts";
import type { Product, AppSettings } from "../lib/types";

const now = Date.now();
const listing = {
  distributorId: "linktechs-us",
  currency: "USD",
  price: 100,
  stockStatus: "in_stock",
  lastChecked: new Date(now).toISOString(),
  priceHistory: [],
};
const product = {
  id: "p",
  name: "Switch",
  listings: [listing],
} as unknown as Product;
const settings = {
  shipToCountry: "TH",
  displayCurrency: "USD",
  notificationsEnabled: true,
  priceAlerts: true,
  forwardersByDestination: {
    TH: [{ country: "US", currency: "USD", perKg: 2 }],
  },
  parcelEstimates: {
    '["TH","USD","p"]': { weight: "2", quotes: {}, deliveredTarget: "124" },
  },
} as unknown as AppSettings;
describe("delivered alerts", () => {
  it("uses the complete route total, and only the event claimant sends", async () => {
    const claim = vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false);
    const send = vi.fn(async () => {});
    await evaluateDeliveredAlerts(settings, [product], claim, send, now);
    await evaluateDeliveredAlerts(settings, [product], claim, send, now);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        triggeredPrice: 124,
        body: expect.stringContaining("via US"),
      }),
    );
    expect(claim.mock.calls[0][0].id).toBe(claim.mock.calls[1][0].id);
  });
  it("skips missing weight, stale, unavailable, disabled and over-budget deals", async () => {
    const claim = vi.fn();
    for (const patch of [
      { price: 101 },
      { stockStatus: "back_order" },
      { lastChecked: "2020-01-01" },
      { priceSource: "manual" },
    ] as const) {
      await evaluateDeliveredAlerts(
        settings,
        [{ ...product, listings: [{ ...product.listings[0], ...patch }] }],
        claim,
        vi.fn(),
        now,
      );
    }
    for (const patch of [
      { priceAlerts: false },
      { notificationsEnabled: false },
      { displayCurrency: "THB" },
      {
        parcelEstimates: {
          '["TH","USD","p"]': {
            weight: "",
            quotes: {},
            deliveredTarget: "124",
          },
        },
      },
    ]) {
      await evaluateDeliveredAlerts(
        { ...settings, ...patch },
        [product],
        claim,
        vi.fn(),
        now,
      );
    }
    expect(claim).not.toHaveBeenCalled();
  });
});
