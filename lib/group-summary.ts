import type { GroupedSearch } from "../hooks/use-grouped-search";
import type { ProductGroup } from "./grouped-search";
import {
  compareRrrOffers,
  rrrCodeMatch,
  rrrCodeMatchLabel,
  rrrCodes,
  type RrrSearchListing,
} from "../shared/rrr-search";
import { compareSearchOffers, budgetLabel } from "./search-offers";
import { formatPrice } from "@shared/currency";
import { getDistributorById } from "@shared/distributors";
import { convertPrice } from "./currency";
import type { EbaySearchListing } from "../shared/ebay-search";

export function listingPrice(
  item: EbaySearchListing | RrrSearchListing,
  currency = "USD",
) {
  if (item.price === null || !item.currency) return "Price unavailable";
  const converted =
    item.currency !== currency
      ? convertPrice(item.price, item.currency, currency)
      : null;
  return `${formatPrice(item.price, item.currency)} ${item.currency}${converted === null ? "" : ` (≈ ${formatPrice(converted, currency)} ${currency})`}`;
}
export function groupSummary(
  group: Extract<ProductGroup, { kind: "parts" | "catalog" }>,
  search: Pick<GroupedSearch, "home" | "budget" | "costs"> & {
    code?: string;
  },
) {
  const { home, budget, costs, code } = search;
  const currency = home.displayCurrency || "USD";
  if (group.kind === "parts") {
    const offers = compareRrrOffers(
      group.offers,
      costs,
      false,
      home.shipToCountry,
    ).sort((a, b) => {
      const amount = (x: typeof a) =>
        x.item.availability === "instant" &&
        home.shipToCountry &&
        x.total !== null
          ? x.total
          : Infinity;
      const comparable = (item: RrrSearchListing) =>
        convertPrice(item.price, item.currency, currency) ?? Infinity;
      return amount(a) - amount(b) || comparable(a.item) - comparable(b.item);
    });
    const rows = offers.map(({ item, total }) => {
      const amount =
        item.availability === "instant" && home.shipToCountry ? total : null;
      const detail = [
        item.seller,
        item.sellerCountryName ?? item.sellerCountry,
        rrrCodes(item),
        code && rrrCodeMatchLabel(item, code),
        item.fitment && `Donor: ${item.fitment}`,
        item.warrantyDays && `${item.warrantyDays} day warranty`,
        item.availability === "instant"
          ? "Listed as available"
          : "Check availability",
        total !== null &&
          `Manual estimate ${formatPrice(total, "EUR")}${home.shipToCountry ? ` to ${home.shipToCountry}` : ""}`,
        budgetLabel(budget, amount, "EUR"),
      ]
        .filter(Boolean)
        .join(" · ");
      return { item, detail, price: listingPrice(item, currency), amount };
    });
    const first = rows[0];
    const firstMatch = code ? rrrCodeMatch(first.item, code) : "none";
    const evidence =
      firstMatch === "none"
        ? code
          ? "Check OEM code · Fitment unverified"
          : group.code
            ? "Fitment unverified"
            : "Possible match"
        : `${rrrCodeMatchLabel(first.item, code!)} · Fitment unverified`;
    return {
      kind: "parts" as const,
      title: group.code
        ? `${group.code} · ${group.make || "Make unconfirmed"}`
        : first.item.title,
      summary: `RRR · Used · ${evidence} · ${first.amount !== null ? `Est. ${formatPrice(first.amount, "EUR")} to ${home.shipToCountry}` : `${first.price} before shipping`}`,
      rows,
    };
  }
  const rows = compareSearchOffers(group.offers, home).map((row) => {
    const seller = getDistributorById(row.distributorId);
    const extra = [
      seller?.country,
      row.source,
      Number.isFinite(row.total) &&
        (home.includeImportEstimate
          ? "Import estimate enabled"
          : "Excludes import charges"),
      budgetLabel(budget, row.total, currency),
    ]
      .filter(Boolean)
      .join(" · ");
    return { ...row, extra };
  });
  const first = rows[0];
  return {
    kind: "catalog" as const,
    rows,
    summary: first
      ? Number.isFinite(first.total)
        ? first.detail
        : `${first.title} · ${first.detail}`
      : "",
  };
}
