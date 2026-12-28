import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  permission: true,
  addResult: true,
  addThrows: false,
  scheduleResult: "notification-1" as string | null,
  scheduleThrows: false,
  added: [] as unknown[],
}));

vi.mock("@/lib/storage", () => ({
  addAlert: vi.fn(async (alert: unknown) => {
    if (state.addThrows) throw new Error("quota");
    if (state.addResult) state.added.push(alert);
    return state.addResult;
  }),
}));

vi.mock("@/lib/notifications", () => ({
  ensureNotificationPermission: vi.fn(async () => state.permission),
  schedulePriceAlert: vi.fn(async () => {
    if (state.scheduleThrows) throw new Error("scheduler");
    return state.scheduleResult;
  }),
}));

import { createPriceAlert } from "../lib/create-price-alert";

const input = {
  productId: "p1",
  productName: "Test Product",
  targetPrice: 100,
  currency: "USD",
  distributorId: "dist-1",
};

describe("createPriceAlert", () => {
  beforeEach(() => {
    state.permission = true;
    state.addResult = true;
    state.addThrows = false;
    state.scheduleResult = "notification-1";
    state.scheduleThrows = false;
    state.added = [];
  });

  it("saves then schedules and returns both flags", async () => {
    const result = await createPriceAlert(input);
    expect(result.saved).toBe(true);
    expect(result.scheduled).toBe(true);
    expect(result.alert).toMatchObject({ distributorId: "dist-1", targetPrice: 100 });
    expect(state.added).toHaveLength(1);
  });

  it("stores the percentage baseline", async () => {
    const result = await createPriceAlert({
      ...input,
      targetPrice: 90,
      dropPercent: 10,
      baselinePrice: 100,
    });
    expect(result.alert).toMatchObject({
      targetPrice: 90,
      dropPercent: 10,
      baselinePrice: 100,
    });
  });

  it("does not attach percentage metadata to a rise alert", async () => {
    const result = await createPriceAlert({
      ...input,
      targetPrice: 110,
      direction: "rise",
      dropPercent: 10,
      baselinePrice: 100,
    });
    expect(result.alert?.dropPercent).toBeUndefined();
    expect(result.alert?.baselinePrice).toBeUndefined();
  });

  it("saves an alert without scheduling when permission is denied", async () => {
    state.permission = false;
    const result = await createPriceAlert(input);
    expect(result.saved).toBe(true);
    expect(result.scheduled).toBe(false);
    expect(result.reason).toBe("permission");
    expect(result.alert?.id).toMatch(/^alert-/);
    expect(state.added).toHaveLength(1);
  });

  it("keeps the saved alert when scheduling fails", async () => {
    state.scheduleThrows = true;
    const result = await createPriceAlert(input);
    expect(result.saved).toBe(true);
    expect(result.scheduled).toBe(false);
    expect(state.added).toHaveLength(1);
  });

  it("reports a duplicate without scheduling again", async () => {
    state.addResult = false;
    const result = await createPriceAlert(input);
    expect(result).toEqual({
      saved: false,
      scheduled: false,
      reason: "duplicate",
    });
  });

  it("reports a save failure without scheduling", async () => {
    state.addThrows = true;
    const result = await createPriceAlert(input);
    expect(result).toEqual({
      saved: false,
      scheduled: false,
      reason: "save_failed",
    });
  });

  it("gives a replacement a distinct id so it cannot mutate the original history", async () => {
    const first = await createPriceAlert(input);
    const second = await createPriceAlert(input);
    expect(first.alert?.id).not.toBe(second.alert?.id);
  });
});
