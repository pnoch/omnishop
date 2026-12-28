import { isValidElement } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { DataSection } from "@/components/settings/data-section";
import type { BackOrderReminder } from "@/lib/types";

const device = vi.hoisted(() => ({
  OS: "android",
  schedule: vi.fn(),
  cancel: vi.fn(),
  save: vi.fn(),
  watches: vi.fn(),
  pick: vi.fn(),
  alert: vi.fn(),
}));

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useState: () => [false, vi.fn()],
}));
vi.mock("react-native", () => ({
  Platform: device,
  View: "View",
  Text: "Text",
  TouchableOpacity: "Button",
}));
vi.mock("expo-haptics", () => ({
  impactAsync: vi.fn(),
  ImpactFeedbackStyle: {},
}));
vi.mock("@/hooks/use-colors", () => ({ useColors: () => ({}) }));
vi.mock("@/components/settings/section-header", () => ({
  SectionHeader: "Header",
}));
vi.mock("@/components/settings/setting-row", () => ({ SettingRow: "Row" }));
vi.mock("@/lib/alert", () => ({ showAlert: device.alert }));
vi.mock("@/lib/backup-files", () => ({ pickBackupFile: device.pick }));
vi.mock("@/lib/csv-export", () => ({}));
vi.mock("@/lib/csv", () => ({}));
vi.mock("@/lib/notifications", () => ({
  scheduleBackOrderReminder: device.schedule,
  cancelNotification: device.cancel,
}));
vi.mock("@/lib/storage", () => ({
  getWatchlist: () => [],
  getAlerts: () => [],
  getStockWatches: () => [],
  getSettings: () => ({ notificationsEnabled: true }),
  getBackOrderReminders: () => local,
  saveWatchlist: vi.fn(),
  saveAlerts: vi.fn(),
  setItemSyncMeta: vi.fn(),
  saveStockWatches: device.watches,
  updateReminders: async (
    update: (rows: BackOrderReminder[]) => BackOrderReminder[],
  ) => device.save(await update(local)),
}));

const incoming = {
  id: "r",
  productId: "p",
  productName: "Router",
  distributorId: "d",
  distributorName: "Shop",
  createdAt: "2026-01-01",
  reminderDate: "2099-01-01T12:00:00Z",
  notificationId: "foreign",
};
const local = [
  { ...incoming, notificationId: "old" },
  { ...incoming, id: "keep", notificationId: "untouched" },
];

async function confirmImport() {
  function findButton(node: unknown): (() => Promise<void>) | undefined {
    if (Array.isArray(node)) return node.map(findButton).find(Boolean);
    if (
      !isValidElement<{
        accessibilityLabel?: string;
        onPress?: () => Promise<void>;
        children?: unknown;
        right?: unknown;
      }>(node)
    )
      return;
    if (node.props.accessibilityLabel === "Import backup")
      return node.props.onPress;
    return findButton(node.props.children) ?? findButton(node.props.right);
  }
  const press = findButton(DataSection());
  if (!press) throw new Error("Import button missing");
  await press();
  expect(device.schedule).not.toHaveBeenCalled();
  await device.alert.mock.calls[0][2][1].onPress();
}

beforeEach(() => {
  vi.resetAllMocks();
  device.OS = "android";
  device.schedule.mockResolvedValue("new");
  device.cancel.mockResolvedValue(undefined);
  device.pick.mockResolvedValue(
    JSON.stringify({
      format: "omnishop-backup",
      version: 1,
      reminders: [
        incoming,
        { ...incoming, id: "past", reminderDate: "2000-01-01" },
        { ...incoming, id: "bad", reminderDate: "invalid" },
        { ...incoming, id: "stock", reminderType: "back_in_stock" },
      ],
      stockWatches: [{ ...incoming, id: "watch" }],
    }),
  );
});

it("schedules only imported future dates and replaces only the previous device notification", async () => {
  await confirmImport();
  expect(device.schedule).toHaveBeenCalledTimes(1);
  expect(device.schedule).toHaveBeenCalledWith(
    "Router",
    "Shop",
    new Date(incoming.reminderDate),
    "p",
  );
  expect(
    device.save.mock.calls[0][0].map(
      (r: BackOrderReminder) => r.notificationId,
    ),
  ).toEqual(["new", "untouched", undefined, undefined, undefined]);
  expect(device.watches.mock.calls[0][0][0].notificationId).toBeUndefined();
  expect(device.cancel.mock.calls).toEqual([["old"]]);
});

it.each(["web", "android"])(
  "saves without foreign IDs when scheduling is unavailable on %s",
  async (os) => {
    device.OS = os;
    device.schedule.mockResolvedValue(null);
    await confirmImport();
    expect(device.save.mock.calls[0][0][0].notificationId).toBeUndefined();
    expect(device.schedule).toHaveBeenCalledTimes(os === "web" ? 0 : 1);
    expect(device.cancel.mock.calls).toEqual(os === "web" ? [] : [["old"]]);
    expect(device.alert.mock.calls[1][0]).toBe("Backup Imported");
    if (os !== "web")
      expect(device.alert.mock.calls[1][1]).toContain("not scheduled: 1");
  },
);

it("continues scheduling after one rejection and keeps the last copy of a duplicate", async () => {
  device.pick.mockResolvedValue(
    JSON.stringify({
      format: "omnishop-backup",
      version: 1,
      reminders: [
        incoming,
        incoming,
        { ...incoming, id: "next", reminderType: "date" },
      ],
    }),
  );
  device.schedule.mockRejectedValueOnce(new Error("permission unavailable"));
  device.cancel.mockRejectedValueOnce(new Error("expired"));
  await confirmImport();
  expect(device.schedule).toHaveBeenCalledTimes(2);
  expect(
    device.save.mock.calls[0][0].map(
      (r: BackOrderReminder) => r.notificationId,
    ),
  ).toEqual([undefined, "untouched", "new"]);
  expect(device.alert.mock.calls[1][0]).toBe("Backup Imported");
});

it("rolls back only newly scheduled notifications if storage fails", async () => {
  device.save.mockRejectedValue(new Error("disk full"));
  await confirmImport();
  expect(device.cancel.mock.calls).toEqual([["new"]]);
  expect(device.alert.mock.calls[1][0]).toBe("Import failed");
});
