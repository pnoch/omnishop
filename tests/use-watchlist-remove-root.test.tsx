// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  platform: "web",
  alerts: [] as any[],
  reminders: [] as any[],
  watches: [] as any[],
  pendingAction: null as null | (() => unknown),
  failRemoval: false,
  failUndo: false,
}));

const mocks = vi.hoisted(() => ({
  addAlert: vi.fn(),
  addBackOrderReminder: vi.fn(),
  addStockWatch: vi.fn(),
  addToWatchlist: vi.fn(),
  getAlerts: vi.fn(),
  getBackOrderReminders: vi.fn(),
  getStockWatches: vi.fn(),
  removeFromWatchlist: vi.fn(),
  scheduleBackOrderReminder: vi.fn(),
  showAppAlert: vi.fn(),
}));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return state.platform;
    },
  },
}));
vi.mock("expo-haptics", () => ({
  notificationAsync: vi.fn(),
  NotificationFeedbackType: { Warning: "warning" },
}));
vi.mock("@shared/log", () => ({ log: { error: vi.fn() } }));

vi.mock("@/lib/storage", () => ({
  addAlert: mocks.addAlert,
  addBackOrderReminder: mocks.addBackOrderReminder,
  addStockWatch: mocks.addStockWatch,
  addToWatchlist: mocks.addToWatchlist,
  getAlerts: mocks.getAlerts,
  getBackOrderReminders: mocks.getBackOrderReminders,
  getStockWatches: mocks.getStockWatches,
  removeFromWatchlist: mocks.removeFromWatchlist,
}));
vi.mock("@/lib/notifications", () => ({
  scheduleBackOrderReminder: mocks.scheduleBackOrderReminder,
}));
vi.mock("@/lib/alert", () => ({ showAlert: mocks.showAppAlert }));

import type { BackOrderReminder } from "../lib/types";
import { useWatchlistRemove } from "../hooks/use-watchlist-remove";

const product = {
  id: "p1",
  name: "Product One",
  modelNumber: "P1",
  isWatched: true,
  listings: [],
} as any;

const futureReminder: BackOrderReminder = {
  id: "r1",
  productId: "p1",
  productName: "Product One",
  distributorId: "d1",
  distributorName: "Distributor One",
  reminderDate: new Date(Date.now() + 86_400_000).toISOString(),
  notificationId: "old-notif",
  reminderType: "date",
  createdAt: "2026-01-01T00:00:00.000Z",
};
const pastReminder = {
  ...futureReminder,
  id: "r2",
  reminderDate: "2020-01-01T00:00:00.000Z",
};
const alert = {
  id: "a1",
  productId: "p1",
  targetPrice: 100,
  currency: "USD",
  createdAt: "2026-01-01T00:00:00.000Z",
  isActive: true,
};
const watch: BackOrderReminder = {
  ...futureReminder,
  id: "w1",
  reminderType: "back_in_stock",
};

function setup(overrides: Record<string, unknown> = {}) {
  const selectedIds = new Set<string>();
  const exitSelection = vi.fn();
  const reload = vi.fn().mockResolvedValue(undefined);
  const reloadAlerts = vi.fn().mockResolvedValue(undefined);
  const loadData = vi.fn().mockResolvedValue(undefined);
  const showAlert = vi.fn();
  const props = {
    selectedIds,
    exitSelection,
    reload,
    reloadAlerts,
    loadData,
    showAlert,
    ...overrides,
  };
  const hook = renderHook(() => useWatchlistRemove(props as any));
  return {
    ...hook,
    selectedIds,
    exitSelection,
    reload,
    reloadAlerts,
    loadData,
    showAlert,
  };
}

beforeEach(() => {
  state.platform = "web";
  state.alerts = [alert, { ...alert, id: "a2", productId: "p2" }];
  state.reminders = [futureReminder, pastReminder];
  state.watches = [watch];
  state.pendingAction = null;
  state.failRemoval = false;
  state.failUndo = false;

  mocks.addAlert.mockReset().mockResolvedValue(undefined);
  mocks.addBackOrderReminder.mockReset().mockResolvedValue({
    replacedNotificationId: null,
  });
  mocks.addStockWatch.mockReset().mockResolvedValue(undefined);
  mocks.addToWatchlist.mockReset().mockImplementation(async () => {
    if (state.failUndo) throw new Error("undo failed");
  });
  mocks.getAlerts.mockReset().mockImplementation(async () => state.alerts);
  mocks.getBackOrderReminders
    .mockReset()
    .mockImplementation(async () => state.reminders);
  mocks.getStockWatches.mockReset().mockImplementation(async () => state.watches);
  mocks.removeFromWatchlist.mockReset().mockImplementation(async () => {
    if (state.failRemoval) throw new Error("remove failed");
  });
  mocks.scheduleBackOrderReminder
    .mockReset()
    .mockResolvedValue("new-notif");
  mocks.showAppAlert
    .mockReset()
    .mockImplementation((_title, _message, buttons) => {
      state.pendingAction =
        buttons?.find((button: any) => button.style === "destructive")
          ?.onPress ?? null;
    });
});

afterEach(cleanup);

describe("useWatchlistRemove", () => {
  it("separates legacy trigger history sharing the replacement's id on undo", async () => {
    const { result } = setup();
    const past = { ...alert, isActive: false, triggeredAt: "2026-02-01", triggeredPrice: 90 };
    act(() => result.current.showUndoBar(product, [alert, past]));
    await act(async () => { await result.current.handleUndo(); });
    expect(mocks.addAlert).toHaveBeenCalledWith(alert);
    expect(mocks.addAlert).toHaveBeenCalledWith({ ...past, id: expect.not.stringMatching(/^a1$/) });
  });
  it("removes a product and shows the undo bar with its cascade", async () => {
    const { result, reload, reloadAlerts } = setup();

    await act(async () => {
      await result.current.removeProductWithUndo(product);
    });

    expect(mocks.removeFromWatchlist).toHaveBeenCalledWith("p1");
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reloadAlerts).toHaveBeenCalledTimes(1);
    expect(result.current.undoProduct?.id).toBe("p1");
  });

  it("confirms before deleting and then removes", async () => {
    const { result } = setup();

    act(() => result.current.handleDelete(product));
    expect(mocks.showAppAlert).toHaveBeenCalledWith(
      "Remove Product",
      expect.stringContaining("Product One"),
      expect.any(Array),
    );

    await act(async () => {
      await state.pendingAction?.();
    });
    expect(mocks.removeFromWatchlist).toHaveBeenCalledWith("p1");
  });

  it("undoes a removal, restoring alerts, reminders and watches", async () => {
    const { result, reload, reloadAlerts } = setup();
    act(() =>
      result.current.showUndoBar(
        product,
        [alert],
        [futureReminder, pastReminder],
        [watch],
      ),
    );

    await act(async () => {
      await result.current.handleUndo();
    });

    expect(mocks.addToWatchlist).toHaveBeenCalledWith(product);
    expect(mocks.addAlert).toHaveBeenCalledWith(alert);
    expect(mocks.scheduleBackOrderReminder).toHaveBeenCalledTimes(1);
    expect(mocks.scheduleBackOrderReminder).toHaveBeenCalledWith(
      "Product One",
      "Distributor One",
      expect.any(Date),
      "p1",
    );
    expect(mocks.addBackOrderReminder).toHaveBeenCalledWith(
      expect.objectContaining({ id: "r1", notificationId: "new-notif" }),
    );
    expect(mocks.addBackOrderReminder).toHaveBeenCalledWith(
      expect.objectContaining({ id: "r2", notificationId: "old-notif" }),
    );
    expect(mocks.addStockWatch).toHaveBeenCalledWith(watch);
    expect(result.current.undoProduct).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reloadAlerts).toHaveBeenCalledTimes(1);
  });

  it("reports a failed removal", async () => {
    state.failRemoval = true;
    const { result, showAlert } = setup();

    await act(async () => {
      await result.current.removeProductWithUndo(product);
    });

    expect(showAlert).toHaveBeenCalledWith(
      "Remove failed",
      expect.any(String),
    );
    expect(result.current.undoProduct).toBeNull();
  });

  it("reports a failed undo", async () => {
    state.failUndo = true;
    const { result, showAlert } = setup();
    act(() => result.current.showUndoBar(product, [alert], [], []));

    await act(async () => {
      await result.current.handleUndo();
    });

    expect(showAlert).toHaveBeenCalledWith(
      "Undo failed",
      expect.any(String),
    );
  });

  it("bulk deletes selected products and exits selection", async () => {
    const selectedIds = new Set(["p1", "p2"]);
    const { result, exitSelection, reload } = setup({ selectedIds });

    act(() => result.current.handleBulkDelete());
    expect(mocks.showAppAlert).toHaveBeenCalledWith(
      "Remove Products",
      expect.stringContaining("2 products"),
      expect.any(Array),
    );

    await act(async () => {
      await state.pendingAction?.();
    });
    expect(mocks.removeFromWatchlist).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(exitSelection).toHaveBeenCalledTimes(1);
  });

  it("reports a failed bulk delete without exiting selection", async () => {
    state.failRemoval = true;
    const selectedIds = new Set(["p1"]);
    const { result, exitSelection, showAlert } = setup({ selectedIds });

    act(() => result.current.handleBulkDelete());
    await act(async () => {
      await state.pendingAction?.();
    });

    expect(showAlert).toHaveBeenCalledWith(
      "Delete Failed",
      expect.any(String),
    );
    expect(exitSelection).not.toHaveBeenCalled();
  });

  it("reloads and exits selection after a bulk tag change", () => {
    const { result, reload, loadData, exitSelection } = setup();

    act(() => result.current.handleBulkTagChanged());

    expect(reload).toHaveBeenCalledTimes(1);
    expect(loadData).toHaveBeenCalledTimes(1);
    expect(exitSelection).toHaveBeenCalledTimes(1);
  });

  it("clears the undo bar after five seconds", () => {
    vi.useFakeTimers();
    try {
      const { result } = setup();
      act(() => result.current.showUndoBar(product));
      expect(result.current.undoProduct?.id).toBe("p1");

      act(() => vi.advanceTimersByTime(5000));
      expect(result.current.undoProduct).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
