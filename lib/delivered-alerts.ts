import { formatPrice } from "@shared/currency";
import { getDistributorById } from "@shared/distributors";
import { isAcquired } from "./acquired";
import { checkPriceAnomaly } from "./alert-integrity";
import { parcelKey, parseAmount, rankByLandedCost } from "./delivery-routes";
import { landedCostOptions, resolveDestination } from "./destination";
import { isAutomaticProduct } from "./marketplace";
import type { AppSettings, NotificationHistoryEntry, Product } from "./types";

type Event = Omit<NotificationHistoryEntry, "read">;

export async function evaluateDeliveredAlerts(
  settings: AppSettings,
  products: Product[],
  claim: (event: Event) => Promise<boolean>,
  send: (event: Event) => Promise<void>,
  now = Date.now(),
) {
  if (
    !settings.notificationsEnabled ||
    !settings.priceAlerts ||
    !settings.parcelEstimates
  )
    return;
  const home = resolveDestination(
    settings.shipToCountry,
    settings.displayCurrency,
    settings,
  );
  if (!home) return;
  for (const product of products) {
    const key = parcelKey(home, product.id);
    const target = parseAmount(
      settings.parcelEstimates[key]?.deliveredTarget ?? "",
    );
    if (!target || isAcquired(product) || !isAutomaticProduct(product))
      continue;
    const offers = (product.listings ?? []).filter((l) => {
      const age = now - Date.parse(l.lastChecked);
      if (
        l.priceSource === "manual" ||
        l.stockStatus !== "in_stock" ||
        !(age >= 0 && age <= 3600000)
      )
        return false;
      const history = (l.priceHistory ?? [])
        .filter((p) => p.currency === l.currency && p.priceSource !== "manual")
        .map((p) => p.price);
      return !checkPriceAnomaly(l.price, history).suspicious;
    });
    const options = landedCostOptions(
      settings.taxExempt,
      settings.includeImportEstimate,
      product.category,
    );
    const best = rankByLandedCost(offers, home, options, product.id)[0];
    if (!best || best.total > target) continue;
    const seller =
      getDistributorById(best.distributorId)?.name ?? best.distributorId;
    const event: Event = {
      id: `delivered:${key}:${new Date(now).toISOString().slice(0, 10)}`,
      title: "Delivered price target met",
      type: "price_drop",
      createdAt: now,
      body: `${product.name}: estimated ${formatPrice(best.total, home.currency)} to ${home.countryCode} from ${seller}${best.via ? ` via ${best.via}` : " direct"}. ${options.includeImportEstimate && !options.taxExempt ? "Includes estimated imports." : "Import charges excluded."}`,
      productId: product.id,
      distributorId: best.distributorId,
      currency: home.currency,
      triggeredPrice: best.total,
    };
    if (await claim(event))
      await send(event).catch(() => {
        /* The in-app notification is already saved. */
      });
  }
}
