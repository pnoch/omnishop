// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  configured: true,
  platform: "web",
  authenticated: true,
  meta: null as any,
  setup: null as any,
  syncNow: vi.fn(),
  refresh: vi.fn(),
  revoked: null as any,
  expired: null as any,
  appStateHandler: null as any,
  pendingAction: null as any,
  removeAppState: vi.fn(),
  pull: vi.fn(),
  push: vi.fn(),
  unregister: vi.fn(),
  defaultStorage: { kind: "storage" },
}));

const mocks = vi.hoisted(() => ({
  setupSync: vi.fn(),
  registerSyncSetup: vi.fn(),
  getSyncSetup: vi.fn(),
  getSyncMeta: vi.fn(),
  showAlert: vi.fn(),
  registerRevoked: vi.fn(),
  registerExpired: vi.fn(),
  resetRevoked: vi.fn(),
  loadFx: vi.fn(),
  maybeRefreshFx: vi.fn(),
  backfill: vi.fn(),
  cleanupDevices: vi.fn(),
  registerPush: vi.fn(),
  syncNotifications: vi.fn(),
}));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return state.platform;
    },
  },
  AppState: {
    addEventListener: (_event: string, handler: any) => {
      state.appStateHandler = handler;
      return { remove: state.removeAppState };
    },
  },
}));

vi.mock("@/constants/oauth", () => ({
  isServerConfigured: () => state.configured,
}));
vi.mock("@/lib/storage", () => ({
  defaultStorage: state.defaultStorage,
  getSyncMeta: mocks.getSyncMeta,
}));
vi.mock("@/lib/sync", () => ({
  setupSync: mocks.setupSync,
  registerSyncSetup: mocks.registerSyncSetup,
  getSyncSetup: mocks.getSyncSetup,
}));
vi.mock("@/lib/alert", () => ({ showAlert: mocks.showAlert }));
vi.mock("@/lib/devices", () => ({
  cleanupStaleDevices: mocks.cleanupDevices,
}));
vi.mock("@/lib/history-sync", () => ({
  backfillLocalHistory: mocks.backfill,
}));
vi.mock("@/lib/server-notifications", () => ({
  syncServerNotifications: mocks.syncNotifications,
}));
vi.mock("@/lib/push-token", () => ({
  registerPushToken: mocks.registerPush,
}));
vi.mock("@/lib/fx", () => ({
  loadFxRates: mocks.loadFx,
  maybeRefreshFxRates: mocks.maybeRefreshFx,
}));
vi.mock("@/lib/device-revoked", () => ({
  registerDeviceRevokedHandler: mocks.registerRevoked,
  resetDeviceRevoked: mocks.resetRevoked,
}));
vi.mock("@/lib/session-expired", () => ({
  registerSessionExpiredHandler: mocks.registerExpired,
}));

import { useAppSync } from "../hooks/use-app-sync";

function setup(overrides: Record<string, unknown> = {}) {
  const props = {
    trpcClient: {
      sync: {
        pull: { query: state.pull },
        push: { mutate: state.push },
      },
    },
    isAuthenticated: state.authenticated,
    refresh: state.refresh,
    ...overrides,
  };
  const hook = renderHook(() => useAppSync(props as any));
  return { ...hook, props };
}

beforeEach(() => {
  state.configured = true;
  state.platform = "web";
  state.authenticated = true;
  state.meta = null;
  state.syncNow.mockReset();
  state.refresh.mockReset();
  state.revoked = null;
  state.expired = null;
  state.appStateHandler = null;
  state.removeAppState.mockReset();
  state.pull.mockReset();
  state.push.mockReset();
  state.unregister.mockReset();
  state.setup = { syncNow: state.syncNow };

  mocks.setupSync.mockReset().mockImplementation(() => state.setup);
  mocks.registerSyncSetup.mockReset().mockReturnValue(state.unregister);
  mocks.getSyncSetup.mockReset().mockReturnValue(state.setup);
  mocks.getSyncMeta.mockReset().mockImplementation(async () => state.meta);
  mocks.showAlert.mockReset().mockImplementation((_title, _message, buttons) => {
    state.pendingAction = buttons?.[0]?.onPress ?? null;
  });
  mocks.registerRevoked.mockReset().mockImplementation((handler: any) => {
    state.revoked = handler;
    return vi.fn();
  });
  mocks.registerExpired.mockReset().mockImplementation((handler: any) => {
    state.expired = handler;
    return vi.fn();
  });
  for (const effect of [
    mocks.resetRevoked,
    mocks.loadFx,
    mocks.maybeRefreshFx,
    mocks.backfill,
    mocks.cleanupDevices,
    mocks.registerPush,
    mocks.syncNotifications,
  ]) {
    effect.mockReset().mockResolvedValue(undefined);
  }
});

afterEach(cleanup);

describe("useAppSync", () => {
  it("sets up sync with the current auth state and cleans up", () => {
    const { unmount } = setup();

    expect(mocks.setupSync).toHaveBeenCalledTimes(1);
    const options = mocks.setupSync.mock.calls[0]![0];
    expect(options.storage).toBe(state.defaultStorage);
    expect(options.isSignedIn()).toBe(true);

    options.pull(123, "cursor-1");
    expect(state.pull).toHaveBeenCalledWith({ since: 123, cursor: "cursor-1" });
    options.push([{ id: "item" }]);
    expect(state.push).toHaveBeenCalledWith({ items: [{ id: "item" }] });

    expect(mocks.registerSyncSetup).toHaveBeenCalledWith(state.setup);
    unmount();
    expect(state.unregister).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the server is not configured", () => {
    state.configured = false;
    setup();

    expect(mocks.setupSync).not.toHaveBeenCalled();
    expect(mocks.loadFx).not.toHaveBeenCalled();
  });

  it("runs the sign-in side effects and sync", async () => {
    setup();

    await waitFor(() => expect(state.syncNow).toHaveBeenCalledTimes(1));
    expect(mocks.resetRevoked).toHaveBeenCalledTimes(1);
    expect(mocks.backfill).toHaveBeenCalledTimes(1);
    expect(mocks.cleanupDevices).toHaveBeenCalledTimes(1);
    expect(mocks.registerPush).toHaveBeenCalledTimes(1);
    expect(mocks.syncNotifications).toHaveBeenCalledTimes(1);
    expect(mocks.loadFx).toHaveBeenCalledTimes(1);
    expect(mocks.maybeRefreshFx).toHaveBeenCalledTimes(1);
  });

  it("skips sign-in side effects when signed out", async () => {
    state.authenticated = false;
    setup();

    await waitFor(() => expect(mocks.loadFx).toHaveBeenCalledTimes(1));
    expect(state.syncNow).not.toHaveBeenCalled();
    expect(mocks.backfill).not.toHaveBeenCalled();
    expect(mocks.registerPush).not.toHaveBeenCalled();
  });

  it("warns on device revocation and refreshes from the action", () => {
    setup();

    act(() => state.revoked());
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Signed Out",
      expect.any(String),
      expect.any(Array),
    );
    act(() => state.pendingAction());
    expect(state.refresh).toHaveBeenCalledTimes(1);
  });

  it("warns on session expiry and refreshes from the action", () => {
    setup();

    act(() => state.expired());
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Session Expired",
      expect.any(String),
      expect.any(Array),
    );
    act(() => state.pendingAction());
    expect(state.refresh).toHaveBeenCalledTimes(1);
  });

  it("retries a failed sync on foreground focus, throttled", async () => {
    state.authenticated = false;
    state.meta = { lastSyncError: "boom" };
    setup();

    act(() => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(state.syncNow).toHaveBeenCalledTimes(1));

    act(() => window.dispatchEvent(new Event("focus")));
    await Promise.resolve();
    expect(state.syncNow).toHaveBeenCalledTimes(1);
  });

  it("ignores foreground focus when the last sync was clean", async () => {
    state.authenticated = false;
    state.meta = { lastSyncError: null };
    setup();

    act(() => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(mocks.getSyncMeta).toHaveBeenCalled());
    expect(state.syncNow).not.toHaveBeenCalled();
  });
});
