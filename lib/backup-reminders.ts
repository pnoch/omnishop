import { Platform } from "react-native";
import type { ApplyResult } from "./backup";
import { cancelNotification, scheduleBackOrderReminder } from "./notifications";
import { updateReminders } from "./storage";
import type { BackOrderReminder } from "./types";

export async function restoreBackupReminders(
  result: ApplyResult,
): Promise<number> {
  const touched = new Set(result.touchedIds.reminders);
  if (!touched.size) return 0;
  const imported: BackOrderReminder[] = [];
  const scheduled = new Set<string>();
  const replaced = new Set<string>();
  let unscheduled = 0;
  for (const reminder of result.reminders) {
    if (!touched.has(reminder.id)) continue;
    const restored = { ...reminder };
    imported.push(restored);
    const date = new Date(reminder.reminderDate);
    if (
      Platform.OS === "web" ||
      (reminder.reminderType !== undefined &&
        reminder.reminderType !== "date") ||
      !(date.getTime() > Date.now())
    )
      continue;
    const id =
      result.settings.notificationsEnabled === false
        ? null
        : await scheduleBackOrderReminder(
            reminder.productName ?? reminder.productId,
            reminder.distributorName ?? reminder.distributorId,
            date,
            reminder.productId,
          ).catch(() => null);
    if (id) {
      restored.notificationId = id;
      scheduled.add(id);
    } else unscheduled++;
  }

  // Permission prompts can leave time for other reminders to change.
  try {
    await updateReminders((current) => {
      const rows = new Map(current.map((row) => [row.id, row]));
      for (const reminder of imported) {
        const old = rows.get(reminder.id)?.notificationId;
        if (Platform.OS !== "web" && old && !scheduled.has(old))
          replaced.add(old);
        rows.set(reminder.id, reminder);
      }
      return [...rows.values()];
    });
  } catch (error) {
    for (const id of scheduled) await cancelNotification(id).catch(() => {});
    throw error;
  }
  for (const id of replaced) await cancelNotification(id).catch(() => {});
  return unscheduled;
}
