export const EBAY_SEARCH_QUERY_MAX = 150;
export const EBAY_SEARCH_LIMIT = 20;
export function describesEradAssembly(title: string) {
  return (
    /\b(?:erad|electric rear axle drive|rear electric motor|rear drive unit)\b/i.test(
      title,
    ) &&
    /\b(?:complete|assembly|assy|full unit)\b/i.test(title) &&
    !/\b(?:incomplete|not complete|for parts|parts only|spares|missing|repair|kits?|seals?|cables?|wiring|harness|mounts?|brackets?|sensors?|bearings?|covers?|controller|inverter|motor only|gearbox only)\b/i.test(
      title,
    )
  );
}
export function alternatePartsQueries(query: string) {
  if (!/^\d{4} Volvo \S+ /i.test(query)) return [];
  const names = [
    "ERAD",
    "electric rear axle drive",
    "rear electric motor",
    "rear drive unit",
  ];
  const alias = new RegExp(`\\s(${names.join("|")})(?=\\s|,|$)`, "i");
  const match = query.match(alias)?.[1];
  if (!match) return [];
  return names
    .filter((name) => name.toLowerCase() !== match.toLowerCase())
    .map((term) => query.replace(alias, ` ${term}`))
    .filter((q) => q.length <= EBAY_SEARCH_QUERY_MAX);
}
export const regionalMarkets = ["GB", "CA", "AU"] as const;
export type EbayMarket = "US" | (typeof regionalMarkets)[number];
export const ebayHosts = {
  US: "www.ebay.com",
  GB: "www.ebay.co.uk",
  CA: "www.ebay.ca",
  AU: "www.ebay.com.au",
} satisfies Record<EbayMarket, string>;

export function regionalSearchLinks(
  query: string,
  parts = false,
  mode: PartCondition = "used",
) {
  return regionalMarkets.map((market) => ({
    label: `Search eBay ${market === "GB" ? "UK" : market}`,
    url: parts
      ? usedPartsUrl(query, mode).replace(ebayHosts.US, ebayHosts[market])
      : `https://${ebayHosts[market]}/sch/i.html?_nkw=${encodeURIComponent(query)}`,
  }));
}

export function orderEbayOffers(
  rows: EbaySearchListing[],
  currency: string,
  convert: (price: number, from: string, to: string) => number | null,
) {
  return rows
    .map((item) => ({
      item,
      amount:
        item.price !== null && item.currency
          ? convert(item.price, item.currency, currency)
          : null,
    }))
    .sort((a, b) => (a.amount ?? Infinity) - (b.amount ?? Infinity))
    .map((row) => row.item);
}

export interface EbaySearchListing {
  market?: EbayMarket;
  regionalUrl?: string;
  country?: string;
  partSearch?: string;
  matchedQuery?: string;
  itemId: string;
  title: string;
  url: string;
  imageUrl: string | null;
  price: number | null;
  currency: string | null;
  condition: string | null;
  seller: string | null;
  shipping: string | null;
}

export const usedPartsCategory = "6030";
export const usedPartsCondition = "3000";
export const partFields = {
  oem: ["OEM part number"],
  vehicle: ["Year", "Make", "Model", "Part name"],
} as const;
export type PartMode = keyof typeof partFields;

export function partQuery(mode: PartMode, values: Record<string, string>) {
  const fields = partFields[mode].map(
    (key) => values[key]?.trim().replace(/\s+/g, " ") ?? "",
  );
  if (fields.some((text) => !text || /https?:\/\//i.test(text)))
    return {
      error: "Complete all fields using a part number or vehicle details.",
    };
  if (
    mode === "vehicle" &&
    (!/^\d{4}$/.test(fields[0]) ||
      Number(fields[0]) < 1886 ||
      Number(fields[0]) > new Date().getFullYear() + 2)
  )
    return { error: "Enter a valid four-digit model year." };
  const query = fields.join(" ");
  if (query.length < 2 || query.length > EBAY_SEARCH_QUERY_MAX)
    return { error: `Use 2 to ${EBAY_SEARCH_QUERY_MAX} characters in total.` };
  return { query };
}

export type PartCondition = "used" | "refurbished" | "both";
export function partIds(mode: PartCondition = "used") {
  const refurbished = ["2000", "2010", "2020", "2030", "2500"];
  return mode === "used"
    ? [usedPartsCondition]
    : mode === "both"
      ? [usedPartsCondition, ...refurbished]
      : refurbished;
}
export function usedPartsUrl(query: string, mode: PartCondition = "used") {
  return `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(query)}&_sacat=${usedPartsCategory}&LH_ItemCondition=${partIds(mode).join("%7C")}`;
}

export function isRefurbished(value: string | null) {
  return /^(?:(?:seller|manufacturer|certified|excellent|very good|good)(?: - | ))?refurbished$/i.test(
    value?.trim() ?? "",
  );
}
export function usedOffers(
  result: EbaySearchResult,
  mode: PartCondition = "used",
): EbaySearchResult {
  if (result.kind !== "results") return result;
  const listings = result.listings.filter(
    (item) =>
      (mode !== "refurbished" &&
        /^(used|pre[- ]owned)$/i.test(item.condition?.trim() ?? "")) ||
      (mode !== "used" && isRefurbished(item.condition)),
  );
  return listings.length
    ? { ...result, listings }
    : { kind: "empty", source: result.source };
}

export type EbaySearchResult =
  | {
      kind: "results";
      source: "api" | "browser";
      listings: EbaySearchListing[];
      unavailableMarkets?: EbayMarket[];
      stopExpansion?: boolean;
    }
  | { kind: "empty"; source: "api" | "browser" }
  | {
      kind: "unavailable";
      reason:
        | "network"
        | "blocked"
        | "busy"
        | "credentials"
        | "unreadable"
        | "not_configured";
    };
