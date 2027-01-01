import { matchesPartCode } from "./search-match";

export const RRR_SEARCH_MAX = 60;

export interface RrrSearchListing {
  source: "rrr";
  itemId: string;
  title: string;
  url: string;
  imageUrl: string | null;
  price: number;
  currency: string;
  condition: "Used";
  seller: string | null;
  sellerCountry: string | null;
  sellerCountryName: string | null;
  fitment: string | null;
  partNumber: string | null;
  manufacturerNumber?: string | null;
  visibleNumbers?: string[];
  warrantyDays: number | null;
  availability: "instant" | "check";
  partSearch?: string;
}

export type RrrSearchResult =
  | {
      kind: "results";
      source: "browser";
      totalCount: number;
      listings: RrrSearchListing[];
    }
  | { kind: "empty"; source: "browser" }
  | {
      kind: "unavailable";
      reason: "network" | "blocked" | "busy" | "unreadable" | "not_configured";
    };

export function rrrSearchUrl(partNumber: string): string {
  return `https://rrr.lt/en/search?q=${encodeURIComponent(partNumber.trim())}&exact=1`;
}

export type RrrCodeMatch = "manufacturer" | "visible" | "none";

export function rrrCodeMatch(
  item: RrrSearchListing,
  code: string,
): RrrCodeMatch {
  if (
    item.manufacturerNumber &&
    matchesPartCode(code, item.manufacturerNumber)
  )
    return "manufacturer";
  if (
    item.visibleNumbers?.some((value) => matchesPartCode(code, value)) ||
    (item.partNumber && matchesPartCode(code, item.partNumber))
  )
    return "visible";
  return "none";
}

export function rrrCodeMatches(item: RrrSearchListing, code: string) {
  return rrrCodeMatch(item, code) !== "none";
}

export function rrrCodeMatchLabel(item: RrrSearchListing, code: string) {
  return {
    manufacturer: "Manufacturer code matches search",
    visible: "Visible listing code matches search",
    none: "Check OEM code against search",
  }[rrrCodeMatch(item, code)];
}

export function rrrCostKey(itemId: string, shipToCountry?: string) {
  return shipToCountry ? `${itemId}@${shipToCountry}` : itemId;
}

export function rrrCodes(item: RrrSearchListing) {
  return (
    [
      item.manufacturerNumber && `Manufacturer: ${item.manufacturerNumber}`,
      item.visibleNumbers?.length &&
        `Visible: ${item.visibleNumbers.join(", ")}`,
    ]
      .filter(Boolean)
      .join(" · ") || (item.partNumber ? `Part: ${item.partNumber}` : "")
  );
}

export function compareRrrOffers(
  items: RrrSearchListing[],
  costs: Record<string, string>,
  sort: boolean,
  shipToCountry?: string,
) {
  const offers = items.map((item) => {
    const extra =
      costs[rrrCostKey(item.itemId, shipToCountry)]
        ?.trim()
        .replace(",", ".") ?? "";
    const total =
      item.currency === "EUR" && /^\d{1,8}(?:\.\d{1,2})?$/.test(extra)
        ? (Math.round(item.price * 100) + Math.round(Number(extra) * 100)) / 100
        : null;
    return { item, total };
  });
  if (sort)
    offers.sort((a, b) => (a.total ?? Infinity) - (b.total ?? Infinity));
  return offers;
}
