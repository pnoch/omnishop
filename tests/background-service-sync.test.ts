import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  settings: { backgroundServiceEnabled: true, checkInterval: "hourly" },
  isPro: true,
  enforceFreeLimits: false,
  reconcile: vi.fn(
    async (_settings: unknown, _opts: unknown) => "enabled" as const,
  ),
}));

vi.mock("@/lib/storage", () => ({
  getSettings: vi.fn(async () => state.settings),
}));
vi.mock("@/lib/entitlements", () => ({
  getEntitlementState: vi.fn(async () => ({ isPro: state.isPro })),
}));
vi.mock("@/lib/pro-features", () => ({
  shouldEnforceFreeLimits: vi.fn(() => state.enforceFreeLimits),
}));
vi.mock("@/lib/background-service-toggle", () => ({
  reconcileBackgroundService: vi.fn(async (settings, opts) => {
    state.reconcile(settings, opts);
    return "enabled" as const;
  }),
}));

import { reconcileStoredBackgroundService } from "../lib/background-service-sync";

beforeEach(() => {
  vi.clearAllMocks();
  state.settings = { backgroundServiceEnabled: true, checkInterval: "hourly" };
  state.isPro = true;
  state.enforceFreeLimits = false;
});

describe("reconcileStoredBackgroundService", () => {
  it("passes stored settings and entitlement gates to reconciliation", async () => {
    await expect(reconcileStoredBackgroundService()).resolves.toBe("enabled");
    expect(state.reconcile).toHaveBeenCalledWith(
      { backgroundServiceEnabled: true, checkInterval: "hourly" },
      { isPro: true, enforceFreeLimits: false },
    );
  });
});
