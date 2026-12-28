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
