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
const partAliasGroups = [
  ["headlight", "headlamp", "head light", "head lamp"],
  ["taillight", "tail light", "tail lamp", "rear lamp", "rear light"],
  ["windscreen", "windshield"],
  ["wing mirror", "side mirror", "door mirror"],
  ["front wing", "front fender"],
  ["bonnet", "hood"],
  ["boot lid", "trunk lid"],
  ["boot floor", "trunk floor"],
  ["turn signal", "indicator", "blinker"],
  ["number plate", "license plate", "registration plate"],
  ["tyre", "tire"],
  ["starter motor", "starter"],
  ["a/c compressor", "ac compressor", "air conditioning compressor"],
  ["a/c condenser", "ac condenser", "air conditioning condenser"],
  ["brake disc", "brake rotor"],
  ["brake servo", "brake booster"],
  ["lambda sensor", "oxygen sensor", "o2 sensor"],
  ["timing belt", "cam belt"],
  ["grille", "grill"],
  ["sill panel", "rocker panel"],
  ["driveshaft", "drive shaft"],
  ["propshaft", "prop shaft"],
  ["wheel bearing", "hub bearing"],
] as const;

function escapePhrase(phrase: string) {
  return phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function genericPartAliases(query: string) {
  const prefix = query.match(/^\d{4}\s+\S+\s+\S+/);
  if (!prefix) return [];
  const results: string[] = [];
  const seen = new Set([query.toLowerCase()]);
  for (const group of partAliasGroups) {
    const tail = query.slice(prefix[0].length);
    const names = [...group].sort((a, b) => b.length - a.length);
    const pattern = new RegExp(
      `\\b(${names.map(escapePhrase).join("|")})\\b`,
      "i",
    );
    const match = tail.match(pattern);
    if (!match) continue;
    for (const term of group) {
      if (term.toLowerCase() === match[1].toLowerCase()) continue;
      const start = prefix[0].length + (match.index ?? 0);
      const candidate = `${query.slice(0, start)}${term}${query.slice(start + match[0].length)}`;
      if (candidate.length > EBAY_SEARCH_QUERY_MAX) continue;
      if (seen.has(candidate.toLowerCase())) continue;
      seen.add(candidate.toLowerCase());
      results.push(candidate);
      if (results.length === 3) return results;
    }
  }
  return results;
}

export function alternatePartsQueries(query: string) {
  const results: string[] = [];
  if (/^\d{4} Volvo \S+ /i.test(query)) {
    const names = [
      "ERAD",
      "electric rear axle drive",
      "rear electric motor",
      "rear drive unit",
    ];
    const alias = new RegExp(`\\s(${names.join("|")})(?=\\s|,|$)`, "i");
    const match = query.match(alias)?.[1];
    if (match) {
      for (const term of names) {
        if (term.toLowerCase() === match.toLowerCase()) continue;
        const candidate = query.replace(alias, ` ${term}`);
        if (
          candidate.length <= EBAY_SEARCH_QUERY_MAX &&
          !results.includes(candidate)
        )
          results.push(candidate);
      }
    }
  }
  for (const candidate of genericPartAliases(query)) {
    if (results.length === 3) break;
    if (!results.includes(candidate)) results.push(candidate);
  }
  return results;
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

export interface EbayShippingQuote {
  cost: number;
  currency: string;
  type: "fixed" | "calculated" | "unknown";
  destination: string | null;
}

export function ebayOfferAmounts(
  item: EbaySearchListing,
  currency: string,
  convert: (price: number, from: string, to: string) => number | null,
  destination?: string,
) {
  const itemAmount =
    item.price !== null && item.currency
      ? convert(item.price, item.currency, currency)
      : null;
  const quote = item.shippingQuote;
  const shippingAmount = quote
    ? quote.currency === currency
      ? quote.cost
      : convert(quote.cost, quote.currency, currency)
    : null;
  const delivered =
    destination &&
    quote?.destination === destination &&
    itemAmount !== null &&
    shippingAmount !== null
      ? Math.round((itemAmount + shippingAmount) * 100) / 100
      : null;
  return { item: itemAmount, shipping: shippingAmount, delivered };
}

export function orderEbayOffers(
  rows: EbaySearchListing[],
  currency: string,
  convert: (price: number, from: string, to: string) => number | null,
  options?: { destination?: string },
) {
  return rows
    .map((item) => {
      const amounts = ebayOfferAmounts(
        item,
        currency,
        convert,
        options?.destination,
      );
      return { item, amount: amounts.item, total: amounts.delivered };
    })
    .sort((a, b) => {
      if (options?.destination) {
        const aTotal = a.total ?? Infinity;
        const bTotal = b.total ?? Infinity;
        if (aTotal !== bTotal) return aTotal - bTotal;
      }
      return (a.amount ?? Infinity) - (b.amount ?? Infinity);
    })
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
  shippingQuote?: EbayShippingQuote;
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
