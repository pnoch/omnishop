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
  "USB-C hub",
  "headphones",
  "docking station",
  "electric kettle",
  "wireless charger",
  "mouse pad",
  "coffee grinder",
] as const;
export type StoreCategory = (typeof storeCategories)[number];

export const storeHosts: Record<StoreCategory, string[]> = {
  "coffee maker": ["www.hario-usa.com", "fellowproducts.com"],
  "USB-C cable": ["www.baseus.com", "satechi.net"],
  "power bank": ["www.baseus.com"],
  "robot vacuum": ["us.roborock.com"],
  "wireless mouse": ["www.keychron.com"],
  "mechanical keyboard": ["www.keychron.com"],
  earbuds: ["www.jlab.com"],
  "air fryer": ["cosori.com"],
  "USB-C hub": ["satechi.net"],
  headphones: ["www.jlab.com"],
  "docking station": ["www.baseus.com"],
  "electric kettle": ["fellowproducts.com"],
  "wireless charger": ["www.nativeunion.com"],
  "mouse pad": ["www.keychron.com"],
  "coffee grinder": ["fellowproducts.com"],
};

export const storeSources = storeCategories.flatMap((category) =>
  storeHosts[category].map((host) => {
    const distributorId = `retail-${host.split(".").at(-2)}`;
    return {
      host,
      category,
      distributorId,
      prefix: `${distributorId}-${category.toLowerCase().replaceAll(" ", "-")}-`,
    };
  }),
);

export function storeSource(key: string) {
  return storeSources.find(
    (s) =>
      key.startsWith(s.prefix) &&
      /^[1-9]\d{0,15}$/.test(key.slice(s.prefix.length)),
  );
}

function tokens(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/\busb[\s-]*c\b/g, "usbc")
      .replace(/\b(\d+)\s+(w|mah|ft|gb)\b/g, "$1$2")
      .replace(
        /\b(maker|cable|vacuum|bank|keyboard|earbud|fryer|hub|headphone|station|kettle|charger|pad|grinder)s\b/g,
        "$1",
      )
      .replace(/\b(burr|brew) grinder\b/g, "$1 coffee grinder")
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
