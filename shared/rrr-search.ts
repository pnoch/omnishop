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

export function rrrCodeMatches(item: RrrSearchListing, code: string) {
  return [
    item.manufacturerNumber,
    item.partNumber,
    ...(item.visibleNumbers ?? []),
  ].some((value) => !!value && matchesPartCode(code, value));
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
) {
  const offers = items.map((item) => {
    const extra = costs[item.itemId]?.trim().replace(",", ".") ?? "";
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
