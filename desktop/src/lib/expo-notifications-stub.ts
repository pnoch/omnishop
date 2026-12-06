// Desktop build stub for expo-notifications. lib/notifications is in the shared
// import graph, but the desktop never schedules OS notifications through Expo —
// web push uses the service worker + Notification API. Resolving the real
// package drags in expo → expo-modules-core's type-only .js shims, which export
// nothing and break Vite's dependency optimizer.
//
// The production build tree-shakes this module entirely, so these no-ops are
// only a bundler and linking target. The call sites are all Platform-gated.

export type Subscription = { remove: () => void };

const subscription = (): Subscription => ({ remove() {} });

export const AndroidImportance = {
  UNKNOWN: 0,
  UNSPECIFIED: 1,
  NONE: 2,
  MIN: 3,
  LOW: 4,
  DEFAULT: 5,
  HIGH: 6,
  MAX: 7,
} as const;

export const SchedulableTriggerInputTypes = {
  DATE: "date",
  TIME_INTERVAL: "timeInterval",
  DAILY: "daily",
  WEEKLY: "weekly",
  MONTHLY: "monthly",
  YEARLY: "yearly",
} as const;

export function setNotificationHandler(_handler: unknown): void {}
export function addNotificationReceivedListener(
  _listener: unknown,
): Subscription {
  return subscription();
}
export function addNotificationResponseReceivedListener(
  _listener: unknown,
): Subscription {
  return subscription();
}

export async function getPermissionsAsync() {
  return { status: "denied", granted: false, canAskAgain: false };
}
export async function requestPermissionsAsync() {
  return { status: "denied", granted: false, canAskAgain: false };
}
export async function scheduleNotificationAsync(
  _input: unknown,
): Promise<string> {
  return "";
}
export async function cancelScheduledNotificationAsync(
  _id: string,
): Promise<void> {}
export async function cancelAllScheduledNotificationsAsync(): Promise<void> {}
export async function setNotificationChannelAsync(): Promise<null> {
  return null;
}
export async function getExpoPushTokenAsync(
  _options?: unknown,
): Promise<{ data: string }> {
  return { data: "" };
}
export async function getLastNotificationResponseAsync(): Promise<null> {
  return null;
}
