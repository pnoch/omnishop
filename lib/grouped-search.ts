import {
  partsIntent,
  shoppingQuery,
  pricePreference,
} from "../shared/src/shopping-query";
import type { EbaySearchListing, PartCondition } from "../shared/ebay-search";
import { rrrCodeMatches, type RrrSearchListing } from "../shared/rrr-search";
import { matchesPartCode } from "../shared/search-match";
import type { SearchOffer, WebLink } from "../shared/web-discovery";
import type { Product } from "./types";

export type CatalogItem = Omit<Product, "addedAt" | "isWatched" | "listings">;
type Part = RrrSearchListing & { make?: string };
export type ProductGroup =
  | { kind: "catalog"; id: string; product: CatalogItem; offers: SearchOffer[] }
  | { kind: "parts"; id: string; code: string; make: string; offers: Part[] }
  | { kind: "ebay"; id: string; item: EbaySearchListing; offers: [] }
  | { kind: "link"; id: string; item: WebLink; offers: [] };
export type SearchInput = {
  catalog?: CatalogItem[];
  offers?: SearchOffer[];
  rrr?: Part[];
  ebay?: EbaySearchListing[];
  links?: WebLink[];
  code?: string;
};
export function searchTerms(query: string) {
  const request = shoppingQuery(query);
  const sort = request.sort;
  const qualifier = /(?:^|[ ,]+)(used|refurbished)(?: only)?(?=[ ,]|$)/i;
  const requested = request.terms.match(qualifier)?.[1]?.toLowerCase();
  const clean = request.terms
    .replace(qualifier, " ")
    .replace(/[, ]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  const intent = partsIntent(clean);
  const condition: PartCondition =
    intent?.mode !== "vehicle" || requested === "used"
      ? "used"
      : requested === "refurbished"
        ? "refurbished"
        : "both";
  return {
    ...request,
    condition,
    deliveredSort: !!sort && /delivered cost$/i.test(sort),
    priceSensitive:
      !!sort ||
      /\bvia\b/i.test(request.delivery) ||
      !!request.budget ||
      pricePreference.test(
        query
          .trim()
          .replace(
            /^(?:find me|i need|show me|looking for|find) (?:an? |the )?/i,
            "",
          ),
      ),
    intent,
    terms:
      intent?.mode === "oem"
        ? intent.values["OEM part number"]
        : intent
          ? clean
          : request.terms,
  };
}
export function groupResults({
  catalog = [],
  offers = [],
  rrr = [],
  ebay = [],
  links = [],
  code,
}: SearchInput): ProductGroup[] {
  const groups: ProductGroup[] = [];
  const ids = new Set<string>(),
    urls = new Set<string>();
  function unique(id: string, url: string) {
    const key = url.split("#")[0];
    if (ids.has(id) || urls.has(key)) return false;
    ids.add(id);
    urls.add(key);
    return true;
  }
  const parts = new Map<string, Extract<ProductGroup, { kind: "parts" }>>();
  for (const row of rrr) {
    if (!unique(`rrr:${row.itemId}`, row.url)) continue;
    const number = row.manufacturerNumber?.trim() || "";
    const make = row.make?.trim() || "";
    const id = JSON.stringify([
      "rrr",
      make.toUpperCase(),
      number.toUpperCase(),
      row.condition,
      number ? "" : row.itemId,
    ]);
    const group = parts.get(id);
    if (group) group.offers.push(row);
    else
      parts.set(id, { kind: "parts", id, code: number, make, offers: [row] });
  }
  const exact = (g: { offers: RrrSearchListing[] }) =>
    !!code && g.offers.some((offer) => rrrCodeMatches(offer, code));
  const exactEbay: ProductGroup[] = [];
  const possibleEbay: ProductGroup[] = [];
  for (const item of ebay) {
    const id = `ebay:${item.itemId}`;
    if (!unique(id, item.url)) continue;
    const group: ProductGroup = { kind: "ebay", id, item, offers: [] };
    if (code && matchesPartCode(code, item.title)) exactEbay.push(group);
    else possibleEbay.push(group);
  }
  for (const group of parts.values()) if (exact(group)) groups.push(group);
  groups.push(...exactEbay);
  for (const product of catalog) {
    const rows = offers.filter(
      (o) =>
        o.productId === product.id &&
        o.modelNumber === product.modelNumber &&
        unique(`${product.id}:${o.distributorId}`, o.url),
    );
    groups.push({ kind: "catalog", id: product.id, product, offers: rows });
  }
  for (const group of parts.values()) if (!exact(group)) groups.push(group);
  groups.push(...possibleEbay);
  for (const item of links) {
    const id = `link:${item.url}`;
    if (unique(id, item.url))
      groups.push({ kind: "link", id, item, offers: [] });
  }
  return groups;
}
