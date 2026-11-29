import { formatPrice } from "@shared/currency";
import {
  evaluateWatchlistDropRule as evaluateRule,
  watchlistDropEventId,
  type WatchlistDropRule,
} from "../../../lib/watchlist-drop-rule";
import type { Product } from "../../../lib/types";

export interface WatchlistDropSettings {
  notificationsEnabled?: boolean;
  priceAlerts?: boolean;
  displayCurrency?: string | null;
  watchlistDropRule?: WatchlistDropRule | null;
}

export interface WatchlistDropStorage {
  getSettings: () => Promise<WatchlistDropSettings>;
  getWatchlist: () => Promise<Product[]>;
  /** Atomic history write; false means another runner already reported it. */
  claimNotificationEvent: (event: {
    id: string;
    type: "price_drop";
    title: string;
    body: string;
    productId?: string;
    triggeredPrice?: number;
    currency?: string;
    createdAt: number;
  }) => Promise<boolean>;
}

export interface WatchlistDropResult {
  attempted: number;
  notified: number;
  skipped: number;
}

/**
 * Desktop parity for the watchlist-wide percentage-drop rule.
 *
 * Mobile evaluates this in lib/background-tasks/price-check.ts. The desktop
 * synced the setting but had no evaluator, so a rule enabled on a phone never
 * fired on the desktop. Same rule engine and the same per-product, per-window
 * history id, so the two platforms cannot double-report the same drop.
 */
export async function evaluateWatchlistDropRule(
  storage: WatchlistDropStorage,
  notify: (title: string, body: string, route?: string) => Promise<boolean>,
  now: number = Date.now(),
): Promise<WatchlistDropResult> {
  const settings = await storage.getSettings();
  const rule = settings.watchlistDropRule ?? null;
  const result: WatchlistDropResult = { attempted: 0, notified: 0, skipped: 0 };
  if (!rule?.enabled) return result;
  if (!settings.notificationsEnabled || !settings.priceAlerts) return result;

  const currency = settings.displayCurrency ?? "USD";
  const products = await storage.getWatchlist().catch(() => []);
  const triggers = evaluateRule(products, rule, currency, now);
  result.attempted = triggers.length;

  for (const trigger of triggers.slice(0, 3)) {
    const windowLabel = rule.windowHours === 168 ? "7 days" : "24 hours";
    const title = "Watchlist Drop Alert";
    const body = `${trigger.productName}'s best price dropped ${Math.round(
      trigger.dropPercent,
    )}% in ${windowLabel} — now ${formatPrice(
      trigger.currentPrice,
      currency,
    )} (was ${formatPrice(trigger.baselinePrice, currency)}).`;

    const claimed = await storage.claimNotificationEvent({
      id: watchlistDropEventId(trigger, rule, now),
      type: "price_drop",
      title,
      body,
      productId: trigger.productId,
      triggeredPrice: trigger.currentPrice,
      currency,
      createdAt: now,
    });
    if (!claimed) {
      result.skipped += 1;
      continue;
    }
    const ok = await notify(title, body, `/product/${trigger.productId}`);
    if (ok) result.notified += 1;
  }
  return result;
}
