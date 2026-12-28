import type {
  Distributor,
  DistributorListing,
  Forwarder,
  ParcelEstimate,
} from "./types";
import { convertPrice } from "./currency";
import { estimateImportDuty } from "@shared/duty";
import { getCountry } from "@shared/countries";

export function regionForCountry(countryCode: string): string | null {
  return getCountry(countryCode)?.region ?? null;
}

/**
 * Shipping cost in the distributor's native currency for a destination country.
 * Explicit country rate first, then the distributor's region rate, else null.
 */
export function resolveShipping(
  distributor: Distributor,
  countryCode: string,
): number | null {
  const table = distributor.shippingCosts;
  if (distributor.shipsOnlyTo && !distributor.shipsOnlyTo.includes(countryCode))
    return null;
  if (!table) return null;
  if (Object.prototype.hasOwnProperty.call(table, countryCode)) {
    return table[countryCode]!;
  }
  const region = regionForCountry(countryCode);
  if (region && Object.prototype.hasOwnProperty.call(table, region)) {
    return table[region]!;
  }
  return null;
}

export interface LandedCost {
  via?: string;
  parcelFee?: number;
  flatFee?: number;
  shippingTaxRate?: number;
  onwardRate?: number;
  distributorId: string;
  price: number;
  shipping: number;
  storeTax: number;
  importEstimate: number;
  total: number;
  currency: string;
  isEstimate: boolean;
}

export interface Destination {
  countryCode: string;
  currency: string;
  forwarders?: Forwarder[];
  parcelEstimates?: Record<string, ParcelEstimate>;
  deliveryFilter?: "all" | "direct" | "forwarding";
}

export interface LandedCostOptions {
  taxExempt?: boolean;
  includeImportEstimate?: boolean;
  category?: string;
}

/**
 * True cost to the buyer's door: converted price + shipping + the store's tax
 * (per its taxMode) + an optional destination import estimate. Returns null when
 * shipping is unknown, so the UI can show "shipping unknown" rather than a wrong
 * number.
 */
export function computeLandedCost(
  listing: DistributorListing,
  distributor: Distributor,
  destination: Destination,
  options: LandedCostOptions,
  sellerQuote?: number,
): LandedCost | null {
  if (
    distributor.shipsOnlyTo &&
    !distributor.shipsOnlyTo.includes(destination.countryCode)
  )
    return null;
  const shippingNative = resolveShipping(distributor, destination.countryCode);

  const price = convertPrice(
    listing.price,
    listing.currency,
    destination.currency,
  );
  if (price === null) return null;
  const shipping =
    sellerQuote ??
    (shippingNative === null
      ? null
      : convertPrice(
          shippingNative,
          distributor.currency,
          destination.currency,
        ));
  if (shipping === null || !Number.isFinite(shipping) || shipping < 0)
    return null;

  const taxExempt = options.taxExempt === true;

  let storeTax = 0;
  if (!taxExempt) {
    if (distributor.taxMode === "origin") {
      const rate =
        typeof listing.taxRate === "number" && Number.isFinite(listing.taxRate)
          ? listing.taxRate
          : 0;
      storeTax = price * rate;
    } else if (distributor.taxMode === "destination") {
      const est = estimateImportDuty(
        price,
        options.category ?? "",
        destination.countryCode,
      );
      storeTax = est ? price * est.vatRate : 0;
    }
  }

  let importEstimate = 0;
  let shippingTaxRate = 0;
  if (!taxExempt && options.includeImportEstimate === true) {
    const est = estimateImportDuty(
      price,
      options.category ?? "",
      destination.countryCode,
    );
    if (est) {
      const base = price + shipping;
      // A destination-tax store already collected VAT in storeTax, so the
      // import estimate must not charge it a second time.
      const rate =
        distributor.taxMode === "destination"
          ? est.dutyRate
          : est.vatRate + est.dutyRate;
      importEstimate = base * rate;
      shippingTaxRate = rate;
    }
  }

  return {
    distributorId: distributor.id,
    price,
    shipping,
    storeTax,
    importEstimate,
    shippingTaxRate,
    total: price + shipping + storeTax + importEstimate,
    currency: destination.currency,
    isEstimate: true,
  };
}
