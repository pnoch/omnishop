import type { WebLink } from "./web-discovery";
import { webQuery } from "./web-discovery";
import { searchTokens, tokenMatchesAny } from "./search-match";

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
  "wireless keyboard",
  "USB-C adapter",
  "french press",
  "drip kettle",
  "pour over",
  "gaming headset",
  "microphone",
  "pressure cooker",
  "cordless vacuum",
  "monitor stand",
  "USB-C charger",
  "coffee scale",
  "food dehydrator",
] as const;
export type StoreCategory = (typeof storeCategories)[number];

export const storeHosts: Record<StoreCategory, string[]> = {
  "coffee maker": ["www.hario-usa.com", "fellowproducts.com"],
  "USB-C cable": ["www.baseus.com", "satechi.net", "www.nativeunion.com"],
  "power bank": ["www.baseus.com", "www.nativeunion.com"],
  "robot vacuum": ["us.roborock.com"],
  "wireless mouse": ["www.keychron.com", "satechi.net"],
  "mechanical keyboard": ["www.keychron.com"],
  earbuds: ["www.jlab.com"],
  "air fryer": ["cosori.com"],
  "USB-C hub": ["satechi.net", "www.baseus.com"],
  headphones: ["www.jlab.com"],
  "docking station": ["www.baseus.com", "satechi.net"],
  "electric kettle": ["fellowproducts.com", "cosori.com", "www.hario-usa.com"],
  "wireless charger": ["www.nativeunion.com", "satechi.net", "www.spigen.com"],
  "mouse pad": ["www.keychron.com"],
  "coffee grinder": ["fellowproducts.com", "www.hario-usa.com"],
  "wireless keyboard": ["www.keychron.com", "satechi.net"],
  "USB-C adapter": ["satechi.net"],
  "french press": ["fellowproducts.com"],
  "drip kettle": ["www.hario-usa.com"],
  "pour over": ["www.hario-usa.com", "fellowproducts.com"],
  "gaming headset": ["www.jlab.com"],
  microphone: ["www.jlab.com"],
  "pressure cooker": ["cosori.com"],
  "cordless vacuum": ["us.roborock.com"],
  "monitor stand": ["satechi.net"],
  "USB-C charger": [
    "www.baseus.com",
    "satechi.net",
    "www.nativeunion.com",
    "www.spigen.com",
  ],
  "coffee scale": ["www.hario-usa.com"],
  "food dehydrator": ["cosori.com"],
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

export type StoreIdentity = {
  source: (typeof storeSources)[number];
  productId: string;
  variantId?: string;
};

const storeNumber = /^[1-9]\d{0,15}$/;

function safeStoreNumber(value: string) {
  return storeNumber.test(value) && Number.isSafeInteger(Number(value));
}

export function storeIdentity(key: string): StoreIdentity | undefined {
  const source = storeSources.find((s) => key.startsWith(s.prefix));
  if (!source) return;
  const match = /^([1-9]\d{0,15})(?:-v([1-9]\d{0,15}))?$/.exec(
    key.slice(source.prefix.length),
  );
  if (
    !match ||
    !safeStoreNumber(match[1]!) ||
    (match[2] && !safeStoreNumber(match[2]))
  )
    return;
  return {
    source,
    productId: match[1]!,
    ...(match[2] ? { variantId: match[2] } : {}),
  };
}

export function storeSource(key: string) {
  return storeIdentity(key)?.source;
}

export function storeVariantKey(key: string, variantId: string) {
  const identity = storeIdentity(key);
  if (!identity || identity.variantId || !safeStoreNumber(variantId))
    return;
  return `${key}-v${variantId}`;
}

function tokens(text: string): string[] {
  return searchTokens(
    text
      .replace(/\b(maker|cable|vacuum|bank|keyboard|earbud|fryer|hub|headphone|station|kettle|charger|pad|grinder|adapter|press|headset|microphone|cooker|stand)s\b/g, "$1")
      .replace(/\b(burr|brew)\s+grinder\b/g, "$1 coffee grinder")
      .replace(/\bmice\b/g, "mouse")
      .replace(/\brobotic\b/g, "robot"),
  );
}

export function matchesStoreCategory(title: string, category: StoreCategory) {
  const words = tokens(title);
  return tokens(category).every((word) =>
    tokenMatchesAny(word, words, false),
  );
}

export function storeCategoriesFor(terms: string): StoreCategory[] {
  if (!webQuery(terms)) return [];
  const words = tokens(terms);
  return storeCategories
    .filter((category) =>
      tokens(category).every((word) => tokenMatchesAny(word, words, false)),
    )
    .slice(0, 3);
}

export function storeCategory(terms: string) {
  return storeCategoriesFor(terms)[0];
}

export function storeSearchParams(categories: readonly StoreCategory[]) {
  const unique = [...new Set(categories)].slice(0, 3);
  if (!unique.length) return null;
  return unique.length === 1
    ? ({ category: unique[0] } as const)
    : ({ categories: unique } as const);
}

export function mergeStoreResults(lists: WebLink[][]): WebLink[] {
  const out: WebLink[] = [];
  const seen = new Set<string>();
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let index = 0; index < longest; index += 1) {
    for (const list of lists) {
      const item = list[index];
      if (!item) continue;
      const key = item.store?.trackingKey ?? item.url;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

const matchingFillers = new Set([
  "best",
  "top",
  "good",
  "great",
  "recommended",
  "cheap",
  "cheaper",
  "cheapest",
  "affordable",
  "inexpensive",
  "budget",
  "deal",
  "option",
  "only",
  "show",
  "first",
  "lowest",
  "price",
  "buy",
  "purchase",
  "online",
  "please",
  "looking",
  "find",
  "for",
  "with",
  "and",
  "the",
  "a",
  "an",
  "me",
  "my",
  "need",
  "want",
  "am",
  "on",
  "i",
  "under",
  "below",
  "less",
  "than",
  "up",
  "to",
  "delivered",
  "shipping",
  "shipped",
  "via",
  "forwarded",
  "from",
  "in",
  "of",
  "is",
  "are",
]);

export function matchingStoreLinks(
  rows: WebLink[],
  terms: string,
  lowest = false,
  stockOnly = false,
  categories: readonly StoreCategory[] = [],
) {
  const requested = tokens(terms).filter((word) => !matchingFillers.has(word));
  const categoryWords = new Set(categories.flatMap((category) => tokens(category)));
  const extra = categories.length
    ? requested.filter((word) => !categoryWords.has(word))
    : requested;
  return rows
    .filter((row) => {
      if (stockOnly && !row.store?.available) return false;
      const brand =
        row.host
          .split(".")
          .at(-2)
          ?.replace(/products$/, "") ?? "";
      const words = tokens(`${brand} ${row.title}`);
      if (categories.length) {
        const rowCategory = row.store?.trackingKey
          ? storeSource(row.store.trackingKey)?.category
          : undefined;
        const categoryMatches = rowCategory
          ? categories.includes(rowCategory) &&
            tokens(rowCategory).every((word) =>
              tokenMatchesAny(word, words, false),
            )
          : categories.some((category) =>
              tokens(category).every((word) =>
                tokenMatchesAny(word, words, false),
              ),
            );
        if (!categoryMatches) return false;
      }
      return extra.every((word) => tokenMatchesAny(word, words));
    })
    .sort((a, b) => {
      const stock = Number(!!b.store?.available) - Number(!!a.store?.available);
      if (stock || !lowest) return stock;
      return (a.store?.usd?.min ?? Infinity) - (b.store?.usd?.min ?? Infinity);
    })
    .slice(0, 6);
}
