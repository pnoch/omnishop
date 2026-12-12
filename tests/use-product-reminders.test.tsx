// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  platform: "web",
  permission: true,
  anyAction: "created" as "created" | "removed",
  watches: [] as any[],
  replacedNotificationId: "old-notif" as string | null,
  pendingButtons: [] as any[],
}));

const mocks = vi.hoisted(() => ({
  ensurePermission: vi.fn(),
  toggleAny: vi.fn(),
  addStockWatch: vi.fn(),
  addReminder: vi.fn(),
  getStockWatches: vi.fn(),
  removeStockWatch: vi.fn(),
  cancelNotification: vi.fn(),
  scheduleConfirmation: vi.fn(),
  scheduleReminder: vi.fn(),
  showAlert: vi.fn(),
}));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return state.platform;
    },
  },
}));
vi.mock("expo-haptics", () => ({
  impactAsync: vi.fn(),
  notificationAsync: vi.fn(),
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success", Error: "error" },
}));
vi.mock("@shared/distributors", () => ({
  getDistributorById: (id: string) => ({ id, name: "Distributor One" }),
}));

vi.mock("@/lib/storage", () => ({
  addBackOrderReminder: mocks.addReminder,
  addStockWatch: mocks.addStockWatch,
  getStockWatches: mocks.getStockWatches,
  removeStockWatch: mocks.removeStockWatch,
}));
vi.mock("@/lib/notifications", () => ({
  cancelNotification: mocks.cancelNotification,
  ensureNotificationPermission: mocks.ensurePermission,
  scheduleBackOrderReminder: mocks.scheduleReminder,
  scheduleStockWatchConfirmation: mocks.scheduleConfirmation,
}));
vi.mock("@/lib/any-watch", () => ({
  toggleAnyWatchRecord: mocks.toggleAny,
}));
vi.mock("@/lib/alert", () => ({ showAlert: mocks.showAlert }));

import { useProductReminders } from "../hooks/use-product-reminders";

function listing(distributorId = "d1"): any {
  return {
    distributorId,
    price: 100,
    currency: "USD",
    stockStatus: "in_stock",
    url: "",
    lastChecked: "2026-01-01T00:00:00.000Z",
    priceHistory: [],
  };
}

function setup(overrides: Record<string, unknown> = {}) {
  const setStockWatches = vi.fn();
  const showToast = vi.fn();
  const props = {
    id: "p1",
    product: { id: "p1", name: "Product One" },
    listings: [listing()],
    stockWatches: {},
    setStockWatches,
    showToast,
    ...overrides,
  };
  const hook = renderHook(() => useProductReminders(props as any));
  return { ...hook, setStockWatches, showToast };
}

function apply(updater: any, previous: Record<string, boolean>) {
  return updater(previous);
}

beforeEach(() => {
  state.platform = "web";
  state.permission = true;
  state.anyAction = "created";
  state.watches = [];
  state.replacedNotificationId = "old-notif";
  state.pendingButtons = [];

  mocks.ensurePermission
    .mockReset()
    .mockImplementation(async () => state.permission);
  mocks.toggleAny.mockReset().mockImplementation(async () => state.anyAction);
  mocks.addStockWatch.mockReset().mockResolvedValue(undefined);
  mocks.addReminder
    .mockReset()
    .mockImplementation(async () => ({
      replacedNotificationId: state.replacedNotificationId,
    }));
  mocks.getStockWatches.mockReset().mockImplementation(async () => state.watches);
  mocks.removeStockWatch.mockReset().mockResolvedValue(undefined);
  mocks.cancelNotification.mockReset().mockResolvedValue(undefined);
  mocks.scheduleConfirmation.mockReset().mockResolvedValue("confirm-notif");
  mocks.scheduleReminder.mockReset().mockResolvedValue("reminder-notif");
  mocks.showAlert.mockReset().mockImplementation((_title, _message, buttons) => {
    state.pendingButtons = buttons ?? [];
  });
});

afterEach(cleanup);

describe("useProductReminders", () => {
  it("starts closed with a reminder a week out", () => {
    const { result } = setup();

    expect(result.current.reminderListing).toBeNull();
    expect(result.current.showDatePicker).toBe(false);
    expect(result.current.togglingWatch).toBe(false);
    const days =
      (result.current.reminderDate.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeCloseTo(7, 0);
  });

  it("creates an any-distributor watch record", async () => {
    const { result, setStockWatches, showToast } = setup();

    await act(async () => {
      await result.current.createAnyWatchRecord();
    });

    expect(mocks.toggleAny).toHaveBeenCalledWith(
      expect.objectContaining({
        isWatching: false,
        productId: "p1",
        productName: "Product One",
      }),
    );
    expect(apply(setStockWatches.mock.calls[0]![0], {})).toEqual({
      "*": true,
    });
    expect(showToast).toHaveBeenCalledWith(
      expect.stringContaining("Watching all distributors"),
      "success",
    );
  });

  it("toggles the any-distributor watch on and off", async () => {
    const created = setup();
    await act(async () => {
      await created.result.current.toggleAnyWatch();
    });
    expect(mocks.toggleAny).toHaveBeenCalledWith(
      expect.objectContaining({ isWatching: false }),
    );
    expect(apply(created.setStockWatches.mock.calls[0]![0], {})).toEqual({
      "*": true,
    });
    expect(created.showToast).toHaveBeenCalledWith(
      expect.stringContaining("Watching all distributors"),
      "success",
    );

    state.anyAction = "removed";
    const removed = setup({ stockWatches: { "*": true } });
    await act(async () => {
      await removed.result.current.toggleAnyWatch();
    });
    expect(mocks.toggleAny).toHaveBeenLastCalledWith(
      expect.objectContaining({ isWatching: true }),
    );
    expect(
      apply(removed.setStockWatches.mock.calls[0]![0], { "*": true }),
    ).toEqual({ "*": false });
    expect(removed.showToast).toHaveBeenCalledWith(
      "Stopped watching all distributors",
      "info",
    );
  });

  it("reports an any-watch failure", async () => {
    mocks.toggleAny.mockRejectedValueOnce(new Error("offline"));
    const { result, showToast } = setup();

    await act(async () => {
      await result.current.toggleAnyWatch();
    });

    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Couldn't update watch",
      expect.any(String),
    );
    expect(result.current.togglingWatch).toBe(false);
    expect(showToast).not.toHaveBeenCalled();
  });

  it("removes an existing distributor watch and its notification", async () => {
    state.watches = [
      {
        id: "w1",
        productId: "p1",
        distributorId: "d1",
        notificationId: "n1",
      },
    ];
    const { result, setStockWatches, showToast } = setup({
      stockWatches: { d1: true },
    });

    await act(async () => {
      await result.current.handleToggleStockWatch(listing());
    });

    expect(mocks.cancelNotification).toHaveBeenCalledWith("n1");
    expect(mocks.removeStockWatch).toHaveBeenCalledWith("w1");
    expect(apply(setStockWatches.mock.calls[0]![0], { d1: true })).toEqual({
      d1: false,
    });
    expect(showToast).toHaveBeenCalledWith(
      "Removed from restock watches",
      "info",
    );
    expect(result.current.togglingWatch).toBe(false);
  });

  it("adds a distributor watch from the scope dialog", async () => {
    const { result, setStockWatches, showToast } = setup();

    await act(async () => {
      await result.current.handleToggleStockWatch(listing());
    });

    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Watch for restock",
      expect.any(String),
      expect.any(Array),
    );
    expect(state.pendingButtons.map((button) => button.text)).toEqual([
      "Cancel",
      "This distributor",
      "Any distributor",
    ]);

    const thisDistributor = state.pendingButtons.find(
      (button) => button.text === "This distributor",
    );
    await act(async () => {
      await thisDistributor.onPress();
    });

    expect(mocks.scheduleConfirmation).toHaveBeenCalledWith(
      "Product One",
      "Distributor One",
    );
    expect(mocks.addStockWatch).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "p1-d1",
        productId: "p1",
        distributorId: "d1",
        scope: "distributor",
        notificationId: "confirm-notif",
      }),
    );
    expect(apply(setStockWatches.mock.calls[0]![0], {})).toEqual({ d1: true });
    expect(showToast).toHaveBeenCalledWith(
      "Reminder set — you'll be notified when back in stock",
      "success",
    );
    expect(result.current.togglingWatch).toBe(false);
  });

  it("saves a distributor watch without scheduling when permission is denied", async () => {
    state.permission = false;
    const { result, showToast } = setup();

    await act(async () => {
      await result.current.handleToggleStockWatch(listing());
    });
    const thisDistributor = state.pendingButtons.find(
      (button) => button.text === "This distributor",
    );
    await act(async () => {
      await thisDistributor.onPress();
    });

    expect(mocks.scheduleConfirmation).not.toHaveBeenCalled();
    expect(mocks.addStockWatch).toHaveBeenCalledWith(
      expect.objectContaining({ notificationId: undefined }),
    );
    expect(showToast).toHaveBeenCalledWith(
      "Restock watch saved — enable notifications to get alerted",
      "info",
    );
  });

  it("reports a failed distributor watch", async () => {
    mocks.addStockWatch.mockRejectedValueOnce(new Error("quota"));
    const { result } = setup();

    await act(async () => {
      await result.current.handleToggleStockWatch(listing());
    });
    const thisDistributor = state.pendingButtons.find(
      (button) => button.text === "This distributor",
    );
    await act(async () => {
      await thisDistributor.onPress();
    });

    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Couldn't set watch",
      expect.any(String),
    );
    expect(result.current.togglingWatch).toBe(false);
  });

  it("can choose any distributor from the scope dialog", async () => {
    const { result, setStockWatches } = setup();

    await act(async () => {
      await result.current.handleToggleStockWatch(listing());
    });
    const anyDistributor = state.pendingButtons.find(
      (button) => button.text === "Any distributor",
    );
    await act(async () => {
      anyDistributor.onPress();
      await Promise.resolve();
    });

    expect(mocks.toggleAny).toHaveBeenCalled();
    expect(apply(setStockWatches.mock.calls[0]![0], {})).toEqual({
      "*": true,
    });
  });

  it("sets a dated reminder and cancels the one it replaced", async () => {
    const { result, showToast } = setup();
    const date = new Date("2026-03-01T00:00:00.000Z");
    act(() => {
      result.current.setReminderListing(listing());
      result.current.setReminderDate(date);
    });

    await act(async () => {
      await result.current.handleSetReminder();
    });

    expect(mocks.scheduleReminder).toHaveBeenCalledWith(
      "Product One",
      "Distributor One",
      date,
      "p1",
    );
    expect(mocks.addReminder).toHaveBeenCalledWith(
      expect.objectContaining({
        id: expect.stringMatching(/^reminder-p1-d1-/),
        reminderDate: "2026-03-01T00:00:00.000Z",
        reminderType: "date",
        notificationId: "reminder-notif",
      }),
    );
    expect(mocks.cancelNotification).toHaveBeenCalledWith("old-notif");
    expect(result.current.reminderListing).toBeNull();
    expect(result.current.showDatePicker).toBe(false);
    expect(showToast).toHaveBeenCalledWith(
      expect.stringContaining("Reminder set for"),
      "success",
    );
  });

  it("saves a dated reminder without scheduling when permission is denied", async () => {
    state.permission = false;
    const { result, showToast } = setup();
    act(() => result.current.setReminderListing(listing()));

    await act(async () => {
      await result.current.handleSetReminder();
    });

    expect(mocks.scheduleReminder).not.toHaveBeenCalled();
    expect(mocks.addReminder).toHaveBeenCalledWith(
      expect.objectContaining({ notificationId: undefined }),
    );
    expect(showToast).toHaveBeenCalledWith(
      "Reminder saved — enable notifications to get reminded",
      "info",
    );
  });

  it("reports a failed dated reminder", async () => {
    mocks.addReminder.mockRejectedValueOnce(new Error("quota"));
    const { result } = setup();
    act(() => result.current.setReminderListing(listing()));

    await act(async () => {
      await result.current.handleSetReminder();
    });

    expect(mocks.showAlert).toHaveBeenCalledWith(
      "Couldn't set reminder",
      expect.any(String),
    );
  });
});
