import { Platform } from "react-native";
import { enableBackgroundService, disableBackgroundService } from "./background-service";
import { isOverlayGranted, requestOverlay } from "@/modules/omnishop-webview-renderer";
import type { AppSettings } from "./types";

export type BackgroundServiceToggleResult =
  | "enabled"
  | "disabled"
  | "permission-required";

export type BackgroundRefreshBlock = "pro" | "manual";

export type BackgroundServiceReconcileResult =
  | BackgroundServiceToggleResult
  | "off";

export function backgroundRefreshBlock(
  checkInterval: AppSettings["checkInterval"],
  opts: { isPro: boolean; enforceFreeLimits: boolean },
): BackgroundRefreshBlock | null {
  if (opts.enforceFreeLimits && !opts.isPro) return "pro";
  if (checkInterval === "manual") return "manual";
  return null;
}

export async function reconcileBackgroundService(
  settings: Pick<AppSettings, "backgroundServiceEnabled" | "checkInterval">,
  opts: { isPro: boolean; enforceFreeLimits: boolean },
): Promise<BackgroundServiceReconcileResult> {
  const blocked = backgroundRefreshBlock(settings.checkInterval, opts);
  if (!settings.backgroundServiceEnabled || blocked) {
    await disableBackgroundService();
    return "disabled";
  }
  if (Platform.OS !== "android") return "off";
  return (await resumeBackgroundServiceIfGranted())
    ? "enabled"
    : "permission-required";
}

// Keeps the native side in sync with the persisted toggle value. Only Android
// renders through the overlay, so only Android needs the display-over-other-apps
// grant; iOS has no such permission and the module reports it as ungranted.
export async function applyBackgroundServiceToggle(
  enabled: boolean,
): Promise<BackgroundServiceToggleResult> {
  if (!enabled) {
    await disableBackgroundService();
    return "disabled";
  }

  if (Platform.OS === "android") {
    try {
      if (!(await isOverlayGranted())) {
        await requestOverlay();
        return "permission-required";
      }
    } catch {
      return "permission-required";
    }
  }

  await enableBackgroundService();
  return "enabled";
}

// Called when the app returns to the foreground. Granting the permission sends
// the user to Android settings, so the toggle cannot finish enabling in place.
export async function resumeBackgroundServiceIfGranted(): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  try {
    if (!(await isOverlayGranted())) return false;
  } catch {
    return false;
  }
  await enableBackgroundService();
  return true;
}
