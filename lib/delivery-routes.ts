import { getCountry } from "@shared/countries";
import { getDistributorById } from "@shared/distributors";
import { estimateImportDuty } from "@shared/duty";
import { convertPrice } from "./currency";
import {
  computeLandedCost,
  resolveShipping,
  type LandedCost,
  type Destination,
  type LandedCostOptions,
} from "./shipping-cost";
import type {
  Distributor,
  DistributorListing,
  Forwarder,
  ParcelEstimate,
} from "./types";

export const dimensionLabels = {
  length: "Length (cm)",
  width: "Width (cm)",
  height: "Height (cm)",
  divisor: "Volumetric divisor",
};
export const dimensionFields = [
  "length",
  "width",
  "height",
  "divisor",
] as const;
export const emptyDimensions = {
  length: "",
  width: "",
  height: "",
  divisor: "5000",
};

export function billedWeight({
  weight,
  dimensions: d,
}: Pick<ParcelEstimate, "weight" | "dimensions">): number | null {
  const actual = parseAmount(weight);
  if (!actual) return null;
  if (!d || ![d.length, d.width, d.height].some((v) => v?.trim()))
    return actual;
  const [length, width, height, divisor] = dimensionFields.map((k) =>
    parseAmount(d[k]),
  );
  if (!length || !width || !height || !divisor) return null;
  const volume = (length * width * height) / divisor;
  return Number.isFinite(volume) ? Math.max(actual, volume) : null;
}

export function parseAmount(input: string): number | null {
  if (typeof input !== "string") return null;
  const text = input.trim().replace(",", ".");
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : null;
}

export function validForwarders(home: string, entries?: Forwarder[]) {
  const seen = new Set([home]);
  if (!Array.isArray(entries)) return [];
  return entries.filter((f) => {
    if (
      !f ||
      !getCountry(f.country) ||
      seen.has(f.country) ||
      typeof f.currency !== "string"
    )
      return false;
    seen.add(f.country);
    return true;
  });
}

function feeFor(
  f: Forwarder,
  currency: string,
  kg: number | null,
  quote?: string,
): number | string {
  if (quote?.trim()) return parseAmount(quote) ?? "Check quote";
  if (f.flat == null && f.perKg == null) return "Enter a quote";
  const flat = f.flat ?? 0;
  const rate = f.perKg ?? 0;
  if (![flat, rate].every((v) => Number.isFinite(v) && v >= 0))
    return "Check rates";
  if (rate > 0 && !kg) return "Enter billed weight";
  return (
    convertPrice(flat + rate * (kg ?? 0), f.currency, currency) ??
    "Exchange rate unavailable"
  );
}

type Seller = { listing: DistributorListing; distributor: Distributor };

export const deliveryFilters = {
  all: "All stores",
  direct: "Direct",
  forwarding: "Forwarding",
};
export type DeliveryFilter = keyof typeof deliveryFilters;

export function deliveryInfo(
  store: Distributor | undefined,
  home: Destination,
  productId?: string,
) {
  if (!store)
    return { direct: false, forwarding: false, label: "Check shipping" };
  const supplied = productId
    ? home.parcelEstimates?.[parcelKey(home, productId)]?.sellerQuotes
    : undefined;
  const hasQuote = (code: string) =>
    parseAmount(supplied?.[`${store.id}:${code}`] ?? "") !== null;
  const canShip = (code: string) =>
    store.shipsOnlyTo?.includes(code) ??
    (hasQuote(code) || resolveShipping(store, code) != null);
  const direct = canShip(home.countryCode);
  const via = store.forwardingProhibited
    ? []
    : validForwarders(home.countryCode, home.forwarders).filter((f) =>
        canShip(f.country),
      );
  const labels = [];
  if (store.shipsOnlyTo?.length)
    labels.push(`${store.shipsOnlyTo.join(", ")} only`);
  if (direct)
    labels.push(
      hasQuote(home.countryCode)
        ? "Direct quote"
        : store.shipsOnlyTo
          ? "Direct shipping"
          : "Direct estimate",
    );
  if (via.length)
    labels.push(
      `Via ${via.map((f) => getCountry(f.country)?.name).join(", ")}${store.shipsOnlyTo ? "" : " (estimated)"}`,
    );
  if (!direct && !via.length)
    labels.push(
      store.shipsOnlyTo?.length && !store.forwardingProhibited
        ? "Add a forwarder in Settings"
        : "Check shipping",
    );
  if (store.forwardingProhibited) labels.push("Forwarding restricted");
  return { direct, forwarding: via.length > 0, label: labels.join(" · ") };
}

export function filterDelivery(
  listings: DistributorListing[],
  home: Destination | null,
) {
  const filter = home?.deliveryFilter;
  if (!home || !filter || filter === "all") return listings;
  return listings.filter(
    (l) =>
      deliveryInfo(getDistributorById(l.distributorId), home, l.productId)[
        filter
      ],
  );
}

export function parcelKey(home: Destination, productId: string) {
  return JSON.stringify([home.countryCode, home.currency, productId]);
}

export function compareRoutes(
  sellers: Seller[],
  home: Destination,
  options: LandedCostOptions,
  forwarders: Forwarder[],
  weight: string,
  quotes: Record<string, string>,
  sellerQuotes: Record<string, string> = {},
  dimensions?: ParcelEstimate["dimensions"],
) {
  const kg = billedWeight({ weight, dimensions });
  const routes = [
    null,
    ...validForwarders(home.countryCode, forwarders),
  ].filter((f) =>
    f ? home.deliveryFilter !== "direct" : home.deliveryFilter !== "forwarding",
  );
  return sellers
    .flatMap(({ listing, distributor }) => {
      if (
        !["in_stock", "back_order"].includes(listing.stockStatus) ||
        !(listing.price > 0) ||
        !Number.isFinite(listing.price)
      )
        return [];
      return routes.map((f) => {
        const via = f?.country ?? null;
        const countryCode = via ?? home.countryCode;
        const crossBorder = distributor.countryCode !== countryCode;
        const blocked =
          f && distributor.forwardingProhibited
            ? "Forwarding restricted"
            : distributor.shipsOnlyTo &&
                !distributor.shipsOnlyTo.includes(countryCode)
              ? `Does not ship to ${countryCode}`
              : null;
        const quoteKey = `${distributor.id}:${countryCode}`;
        const raw = sellerQuotes[quoteKey];
        const quote = raw?.trim() ? parseAmount(raw) : undefined;
        const cost =
          blocked || quote === null
            ? null
            : computeLandedCost(
                listing,
                distributor,
                { ...home, countryCode },
                crossBorder
                  ? options
                  : { ...options, includeImportEstimate: false },
                quote,
              );
        const fee = f ? feeFor(f, home.currency, kg, quotes[f.country]) : 0;
        const row = {
          quoteKey,
          blocked,
          quoted: quote != null,
          onwardRate: 0,
          via,
          seller: distributor.name,
          backOrder: listing.stockStatus === "back_order",
          onwardTax: 0,
          cost,
          fee,
        };
        if (!cost)
          return {
            ...row,
            total: null,
            reason:
              blocked ??
              (quote === null
                ? "Check seller shipping"
                : "Shipping or exchange rate unknown"),
          };
        if (typeof fee === "string")
          return { ...row, total: null, reason: fee };
        const duty = (country: string) =>
          estimateImportDuty(cost.price, options.category ?? "", country);
        const final = duty(home.countryCode);
        const imports = options.includeImportEstimate && !options.taxExempt;
        if (
          (!options.taxExempt &&
            distributor.taxMode === "destination" &&
            !duty(countryCode)) ||
          (imports && ((f && !final) || (crossBorder && !duty(countryCode))))
        ) {
          return { ...row, total: null, reason: "Tax estimate unavailable" };
        }
        // The first leg already includes warehouse taxes. Destination VAT collected there doesn't cover the second border.
        const onwardRate =
          f && imports && final ? final.dutyRate + final.vatRate : 0;
        const onwardTax = (cost.price + cost.shipping + fee) * onwardRate;
        const total = cost.total + fee + onwardTax;
        if (!Number.isFinite(total))
          return { ...row, total: null, reason: "Check amounts" };
        return { ...row, total, onwardTax, onwardRate, reason: null };
      });
    })
    .sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity));
}

export function pricedRoutes(
  listing: DistributorListing,
  home: Destination,
  options: LandedCostOptions,
  productId = listing.productId,
): LandedCost[] {
  const distributor = getDistributorById(listing.distributorId);
  if (!distributor) return [];
  const saved = home.parcelEstimates?.[parcelKey(home, productId)];
  const quotes = saved?.quotes ?? {};
  const forwarders = validForwarders(home.countryCode, home.forwarders);
  const rows = compareRoutes(
    [{ listing, distributor }],
    home,
    options,
    forwarders,
    saved?.weight ?? "",
    quotes,
    saved?.sellerQuotes,
    saved?.dimensions,
  );
  return rows.flatMap(({ cost, via, fee, total, onwardTax, onwardRate }) => {
    if (!cost || total === null || typeof fee !== "number") return [];
    if (!via) return [cost];
    const f = forwarders.find((entry) => entry.country === via);
    // A flat charge is shared within a store shipment. A product quote or weight charge applies per item.
    const flat =
      f && !quotes[via]?.trim()
        ? (convertPrice(f.flat ?? 0, f.currency, home.currency) ?? 0)
        : 0;
    return [
      {
        ...cost,
        via,
        shipping: cost.shipping + fee,
        parcelFee: fee - flat,
        flatFee: flat,
        onwardRate,
        importEstimate: cost.importEstimate + onwardTax,
        total,
      },
    ];
  });
}

export function rankByLandedCost(
  listings: DistributorListing[],
  home: Destination,
  options: LandedCostOptions,
  productId?: string,
) {
  return listings
    .flatMap((l) => pricedRoutes(l, home, options, productId).slice(0, 1))
    .sort(
      (a, b) =>
        a.total - b.total || a.distributorId.localeCompare(b.distributorId),
    );
}
