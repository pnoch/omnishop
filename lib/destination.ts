import type { Destination, LandedCostOptions } from "./landed-cost";
import type { AppSettings } from "./types";

/**
 * The user's shipping destination, or null when they have not chosen one (the
 * caller then falls back to the region-based path).
 */
export function resolveDestination(
  shipToCountry: string | undefined,
  displayCurrency: string | undefined,
  settings?: Pick<
    AppSettings,
    "forwardersByDestination" | "parcelEstimates"
  > | null,
): Destination | null {
  if (!shipToCountry) return null;
  return {
    countryCode: shipToCountry,
    currency: displayCurrency || "USD",
    forwarders: settings?.forwardersByDestination?.[shipToCountry],
    parcelEstimates: settings?.parcelEstimates,
  };
}

export function landedCostOptions(
  taxExempt: boolean | undefined,
  includeImportEstimate: boolean | undefined,
  category?: string,
): LandedCostOptions {
  return {
    taxExempt: taxExempt === true,
    includeImportEstimate: includeImportEstimate === true,
    ...(category ? { category } : {}),
  };
}
