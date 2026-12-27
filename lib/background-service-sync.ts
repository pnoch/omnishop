import { getSettings } from "./storage";
import { getEntitlementState } from "./entitlements";
import { shouldEnforceFreeLimits } from "./pro-features";
import {
  reconcileBackgroundService,
  type BackgroundServiceReconcileResult,
} from "./background-service-toggle";

export async function reconcileStoredBackgroundService(): Promise<BackgroundServiceReconcileResult> {
  const settings = await getSettings();
  const { isPro } = await getEntitlementState();
  return reconcileBackgroundService(settings, {
    isPro,
    enforceFreeLimits: shouldEnforceFreeLimits(),
  });
}
