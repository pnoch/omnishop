import type { PriceAlert } from "./types";

export function newAlertId(): string {
  return `alert-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function alertsForUndo(alerts: PriceAlert[]): PriceAlert[] {
  // Older releases reused the target's id. Keep that id on the live row so
  // pending notifications still refer to it, and separate historical rows.
  const owners = new Map<string, PriceAlert>();
  for (const alert of alerts) {
    if (!owners.has(alert.id) || (alert.isActive && !alert.triggeredAt)) {
      owners.set(alert.id, alert);
    }
  }
  // addAlert prepends, so replay oldest first.
  return alerts.map((alert) =>
    owners.get(alert.id) === alert ? alert : { ...alert, id: newAlertId() },
  ).reverse();
}

// Two distinct user-visible metrics:
// - "armed" (`isAlertActive`): enabled, untriggered, not currently snoozed —
//   the Home "Active Alerts" stat.
// - "open" (`countOpenAlerts`): every untriggered alert the Alerts tab renders
//   as a card (armed + snoozed + paused). The Alerts tab badge/segment uses
//   this so the count matches the cards shown.
export function isAlertActive(
  alert: Pick<PriceAlert, "isActive" | "triggeredAt" | "snoozedUntil">,
  now: number = Date.now(),
): boolean {
  if (!alert.isActive || alert.triggeredAt) return false;
  if (alert.snoozedUntil) {
    const until = Date.parse(alert.snoozedUntil);
    if (Number.isFinite(until) && until > now) return false;
  }
  return true;
}

export function countActiveAlerts(
  alerts: PriceAlert[],
  now: number = Date.now(),
): number {
  return alerts.filter((a) => isAlertActive(a, now)).length;
}

export function canTriggerAlert(alert: PriceAlert | undefined, eventAt?: number): boolean {
  if (!alert || !isAlertActive(alert)) return false;
  if (eventAt == null) return true;
  if (eventAt < Date.parse(alert.createdAt)) return false;
  return isAlertActive(alert, eventAt);
}

export function sameAlertTarget(a: PriceAlert, b: PriceAlert): boolean {
  return (
    a.productId === b.productId &&
    a.targetPrice === b.targetPrice &&
    a.currency === b.currency &&
    (a.distributorId || undefined) === (b.distributorId || undefined) &&
    (a.direction ?? "drop") === (b.direction ?? "drop")
  );
}

/** Every untriggered alert the Alerts tab lists as a card (armed + snoozed + paused). */
export function countOpenAlerts(alerts: PriceAlert[]): number {
  return alerts.filter((a) => !a.triggeredAt).length;
}
