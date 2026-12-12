// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  alerts: [] as any[],
  products: [] as any[],
  reminders: [] as any[],
  watches: [] as any[],
  criterion: [] as any[],
  unread: 0,
  settings: { displayCurrency: "USD" },
  failLoad: false,
  platform: "web",
  pendingAction: null as null | (() => unknown),
  storageListener: null as null | (() => void),
}));

const mocks = vi.hoisted(() => ({
  getAlerts: vi.fn(),
  getWatchlist: vi.fn(),
  getBackOrderReminders: vi.fn(),
  getStockWatches: vi.fn(),
  getCriterionWatches: vi.fn(),
  getUnreadNotificationCount: vi.fn(),
  getSettings: vi.fn(),
  subscribeToStorageChanges: vi.fn(),
  unsubscribe: vi.fn(),
  toggleAlert: vi.fn(),
  removeAlert: vi.fn(),
  snoozeAlert: vi.fn(),
  updateAlert: vi.fn(),
  rearmAlert: vi.fn(),
  removeBackOrderReminder: vi.fn(),
  removeStockWatch: vi.fn(),
  addBackOrderReminder: vi.fn(),
  cancelNotification: vi.fn(),
  scheduleBackOrderReminder: vi.fn(),
  showAlert: vi.fn(),
}));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return state.platform;
    },
  },
}));

vi.mock("expo-router", async () => {
  const React = await import("react");
  return {
    useFocusEffect: (callback: () => void) => {
      React.useEffect(() => {
        callback();
      }, [callback]);
    },
  };
});

vi.mock("expo-haptics", () => ({
  impactAsync: vi.fn(),
  notificationAsync: vi.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
  NotificationFeedbackType: { Success: "success", Warning: "warning" },
}));

vi.mock("@/lib/storage", () => ({
  getAlerts: mocks.getAlerts,
  getWatchlist: mocks.getWatchlist,
  getBackOrderReminders: mocks.getBackOrderReminders,
  getStockWatches: mocks.getStockWatches,
  getCriterionWatches: mocks.getCriterionWatches,
  getUnreadNotificationCount: mocks.getUnreadNotificationCount,
  getSettings: mocks.getSettings,
  subscribeToStorageChanges: mocks.subscribeToStorageChanges,
  toggleAlert: mocks.toggleAlert,
  removeAlert: mocks.removeAlert,
  snoozeAlert: mocks.snoozeAlert,
  updateAlert: mocks.updateAlert,
  rearmAlert: mocks.rearmAlert,
  removeBackOrderReminder: mocks.removeBackOrderReminder,
  removeStockWatch: mocks.removeStockWatch,
  addBackOrderReminder: mocks.addBackOrderReminder,
}));

vi.mock("@/lib/notifications", () => ({
  cancelNotification: mocks.cancelNotification,
  scheduleBackOrderReminder: mocks.scheduleBackOrderReminder,
}));

vi.mock("@/lib/alert", () => ({ showAlert: mocks.showAlert }));
vi.mock("@/lib/alert-savings", () => ({ computeTotalSaved: () => 42 }));
vi.mock("@/lib/alert-state", () => ({
  countOpenAlerts: (alerts: any[]) => alerts.filter((alert) => alert.isActive).length,
}));
vi.mock("@shared/log", () => ({
  log: { error: vi.fn() },
}));

import type { BackOrderReminder } from "../lib/types";
import { useAlertsData } from "../hooks/use-alerts-data";

const alert = {
  id: "a1",
  productId: "p1",
  targetPrice: 100,
  currency: "USD",
  createdAt: "2026-01-01T00:00:00.000Z",
  isActive: true,
};
const triggered = {
  ...alert,
  id: "a2",
  triggeredAt: "2026-01-02T00:00:00.000Z",
};
const product = { id: "p1", name: "Product One" };
const reminder: BackOrderReminder = {
  id: "r1",
  productId: "p1",
  productName: "Product One",
  distributorId: "d1",
  distributorName: "Distributor One",
  reminderDate: "2026-02-01T00:00:00.000Z",
  notificationId: "old-notif",
  reminderType: "date",
  createdAt: "2026-01-01T00:00:00.000Z",
};
const watch: BackOrderReminder = {
  ...reminder,
  id: "w1",
  reminderType: "back_in_stock",
};
const criterion = { id: "c1" };

beforeEach(() => {
  state.alerts = [alert, triggered];
  state.products = [product];
  state.reminders = [reminder];
  state.watches = [watch];
  state.criterion = [criterion];
  state.unread = 4;
  state.settings = { displayCurrency: "USD" };
  state.failLoad = false;
  state.platform = "web";
  state.pendingAction = null;
  state.storageListener = null;

  mocks.getAlerts.mockReset().mockImplementation(async () => {
    if (state.failLoad) throw new Error("load failed");
    return state.alerts;
  });
  mocks.getWatchlist.mockReset().mockImplementation(async () => state.products);
  mocks.getBackOrderReminders
    .mockReset()
    .mockImplementation(async () => state.reminders);
  mocks.getStockWatches.mockReset().mockImplementation(async () => state.watches);
  mocks.getCriterionWatches
    .mockReset()
    .mockImplementation(async () => state.criterion);
  mocks.getUnreadNotificationCount
    .mockReset()
    .mockImplementation(async () => state.unread);
  mocks.getSettings.mockReset().mockImplementation(async () => state.settings);
  mocks.subscribeToStorageChanges
    .mockReset()
    .mockImplementation((listener: () => void) => {
      state.storageListener = listener;
      return mocks.unsubscribe;
    });
  mocks.unsubscribe.mockReset();

  for (const mutation of [
    mocks.toggleAlert,
    mocks.removeAlert,
    mocks.snoozeAlert,
    mocks.updateAlert,
    mocks.rearmAlert,
    mocks.removeBackOrderReminder,
    mocks.removeStockWatch,
    mocks.addBackOrderReminder,
    mocks.cancelNotification,
  ]) {
    mutation.mockReset().mockResolvedValue(undefined);
  }
  mocks.scheduleBackOrderReminder
    .mockReset()
    .mockResolvedValue("new-notif");
  mocks.showAlert.mockReset().mockImplementation((_title, _message, buttons) => {
    state.pendingAction =
      buttons?.find((button: any) => button.style === "destructive")?.onPress ??
      null;
  });
});

afterEach(cleanup);

async function loaded() {
  const hook = renderHook(() => useAlertsData());
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
  return hook;
}

describe("useAlertsData", () => {
  it("loads alerts, reminders, watches and tab counts", async () => {
    const { result } = await loaded();

    expect(result.current.alerts).toHaveLength(2);
    expect(result.current.reminders).toHaveLength(1);
    expect(result.current.stockWatches).toHaveLength(1);
    expect(result.current.displayCurrency).toBe("USD");
    expect(result.current.tabCount).toEqual({
      alerts: 2,
      reminders: 3,
      notifications: 4,
    });
    expect(result.current.triggeredAlerts).toHaveLength(1);
    expect(result.current.totalSaved).toBe(42);
    expect(result.current.getProductName("p1")).toBe("Product One");
    expect(result.current.getProductName("missing")).toBe("Unknown Product");
  });

  it("surfaces a load failure instead of an empty screen", async () => {
    state.failLoad = true;
    const { result } = await loaded();

    expect(result.current.loadError).toBe(
      "Failed to load alerts. Pull to retry.",
    );
  });

  it("refreshes and toggles an alert", async () => {
    const { result } = await loaded();
    await act(async () => {
      await result.current.onRefresh();
    });
    expect(result.current.refreshing).toBe(false);

    await act(async () => {
      await result.current.handleToggle("a1");
    });
    expect(mocks.toggleAlert).toHaveBeenCalledWith("a1");
    expect(mocks.getAlerts).toHaveBeenCalledTimes(3);
  });

  it("confirms before deleting an alert", async () => {
    const { result } = await loaded();
    await act(async () => {
      await result.current.handleDeleteAlert("a1");
    });
    expect(state.pendingAction).toBeTruthy();

    await act(async () => {
      await state.pendingAction?.();
    });
    expect(mocks.removeAlert).toHaveBeenCalledWith("a1");
  });

  it("opens and applies a snooze", async () => {
    const { result } = await loaded();
    act(() => result.current.handleSnoozeAlert("a1"));
    expect(result.current.snoozeTarget?.id).toBe("a1");

    await act(async () => {
      await result.current.handleApplySnooze(2);
    });
    expect(mocks.snoozeAlert).toHaveBeenCalledWith("a1", 2);
    expect(result.current.snoozeTarget).toBeNull();
  });

  it("edits an alert as an absolute target and clears percentage metadata", async () => {
    const { result } = await loaded();
    await act(async () => {
      await result.current.handleUpdateAlert("a1", {
        targetPrice: 90,
        currency: "USD",
        direction: "drop",
        distributorId: null,
        dropPercent: 10,
        baselinePrice: 100,
      });
    });
    expect(mocks.updateAlert).toHaveBeenCalledWith("a1", {
      targetPrice: 90,
      currency: "USD",
      direction: "drop",
      distributorId: null,
      dropPercent: null,
      baselinePrice: null,
    });
  });

  it("re-arms a triggered alert", async () => {
    const { result } = await loaded();
    await act(async () => {
      await result.current.handleRearmAlert("a1");
    });
    expect(mocks.rearmAlert).toHaveBeenCalledWith("a1");
  });

  it("reschedules a reminder after scheduling the replacement first", async () => {
    const { result } = await loaded();
    const future = new Date(Date.now() + 86_400_000);
    act(() => {
      result.current.setRescheduleTarget(reminder);
      result.current.setRescheduleDate(future);
    });

    await act(async () => {
      await result.current.handleReschedule();
    });

    expect(mocks.scheduleBackOrderReminder).toHaveBeenCalledWith(
      "Product One",
      "Distributor One",
      future,
      "p1",
    );
    expect(mocks.cancelNotification).toHaveBeenCalledWith("old-notif");
    expect(mocks.addBackOrderReminder).toHaveBeenCalledWith(
      expect.objectContaining({ id: "r1", notificationId: "new-notif" }),
    );
    expect(result.current.rescheduleTarget).toBeNull();
  });

  it("keeps the old notification id when the new schedule fails", async () => {
    state.platform = "ios";
    mocks.scheduleBackOrderReminder.mockRejectedValueOnce(new Error("denied"));
    const { result } = await loaded();
    act(() => {
      result.current.setRescheduleTarget(reminder);
      result.current.setRescheduleDate(new Date(Date.now() + 86_400_000));
    });

    await act(async () => {
      await result.current.handleReschedule();
    });

    expect(mocks.cancelNotification).not.toHaveBeenCalled();
    expect(mocks.addBackOrderReminder).toHaveBeenCalledWith(
      expect.objectContaining({ id: "r1", notificationId: "old-notif" }),
    );
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Reminder Saved",
      expect.any(String),
    );
  });

  it("rejects a reschedule date in the past", async () => {
    const { result } = await loaded();
    act(() => {
      result.current.setRescheduleTarget(reminder);
      result.current.setRescheduleDate(new Date("2020-01-01T00:00:00.000Z"));
    });

    await act(async () => {
      await result.current.handleReschedule();
    });

    expect(mocks.scheduleBackOrderReminder).not.toHaveBeenCalled();
    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Invalid Date",
      expect.any(String),
    );
  });

  it("reports a failed reschedule save and clears the busy flag", async () => {
    mocks.addBackOrderReminder.mockRejectedValueOnce(new Error("quota"));
    const { result } = await loaded();
    act(() => {
      result.current.setRescheduleTarget(reminder);
      result.current.setRescheduleDate(new Date(Date.now() + 86_400_000));
    });

    await act(async () => {
      await result.current.handleReschedule();
    });

    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Reschedule failed",
      expect.any(String),
    );
    expect(result.current.rescheduling).toBe(false);
    expect(result.current.rescheduleTarget?.id).toBe("r1");
  });

  it("cancels the notification before removing a reminder or watch", async () => {
    const { result } = await loaded();

    await act(async () => {
      await result.current.handleDeleteReminder(reminder);
    });
    await act(async () => {
      await state.pendingAction?.();
    });
    expect(mocks.cancelNotification).toHaveBeenCalledWith("old-notif");
    expect(mocks.removeBackOrderReminder).toHaveBeenCalledWith("r1");

    await act(async () => {
      await result.current.handleRemoveStockWatch(watch);
    });
    await act(async () => {
      await state.pendingAction?.();
    });
    expect(mocks.removeStockWatch).toHaveBeenCalledWith("w1");
  });

  it("reloads on a storage change and unsubscribes on unmount", async () => {
    const { result, unmount } = await loaded();
    expect(result.current.loading).toBe(false);
    expect(mocks.getAlerts).toHaveBeenCalledTimes(1);

    act(() => state.storageListener?.());
    await waitFor(() => expect(mocks.getAlerts).toHaveBeenCalledTimes(2));

    unmount();
    expect(mocks.unsubscribe).toHaveBeenCalled();
  });
});
