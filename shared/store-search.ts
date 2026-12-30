import type { WebLink } from "./web-discovery";
import { webQuery } from "./web-discovery";

export const storeCategories = [
  "coffee maker",
  "USB-C cable",
  "robot vacuum",
  "power bank",
  "wireless mouse",
  "mechanical keyboard",
  "earbuds",
  "air fryer",
] as const;
export type StoreCategory = (typeof storeCategories)[number];

function tokens(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/\busb[\s-]*c\b/g, "usbc")
      .replace(/\b(\d+)\s+(w|mah|ft|gb)\b/g, "$1$2")
      .replace(/\b(maker|cable|vacuum|bank|keyboard|earbud|fryer)s\b/g, "$1")
      .replace(/\bmice\b/g, "mouse")
      .replace(/\brobotic\b/g, "robot")
      .match(/[\p{L}\p{N}]+(?:\.\d+)?/gu) ?? []
  );
}

export function storeCategory(terms: string) {
  if (!webQuery(terms)) return undefined;
  const words = tokens(terms);
  return storeCategories.find((category) =>
    tokens(category).every((word) => words.includes(word)),
  );
}

export function matchingStoreLinks(
  rows: WebLink[],
  terms: string,
  lowest = false,
) {
  const requested = tokens(terms);
  return rows
    .filter((row) => {
      const brand =
        row.host
          .split(".")
          .at(-2)
          ?.replace(/products$/, "") ?? "";
      const words = tokens(`${brand} ${row.title}`);
      return requested.every((word) => words.includes(word));
    })
    .sort((a, b) => {
      const stock = Number(!!b.store?.available) - Number(!!a.store?.available);
      if (stock || !lowest) return stock;
      return (a.store?.usd?.min ?? Infinity) - (b.store?.usd?.min ?? Infinity);
    })
    .slice(0, 6);
}
