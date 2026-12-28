export const EBAY_SEARCH_QUERY_MAX = 150;
export const EBAY_SEARCH_LIMIT = 20;

export interface EbaySearchListing {
  partSearch?: string;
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

export function usedPartsUrl(query: string) {
  return `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(query)}&_sacat=${usedPartsCategory}&LH_ItemCondition=${usedPartsCondition}`;
}

export function usedOffers(result: EbaySearchResult): EbaySearchResult {
  if (result.kind !== "results") return result;
  const listings = result.listings.filter((item) =>
    /^(used|pre[- ]owned)$/i.test(item.condition?.trim() ?? ""),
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
