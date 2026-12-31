import { partQuery, type PartMode } from "../ebay-search";
import { COUNTRIES } from "./countries";
import {
  budgetCurrencyPattern,
  budgetRangePattern,
  isYearRange,
} from "./budget";

export const pricePreference =
  /^(?:cheap(?:est)?|affordable|low[- ]cost|inexpensive|budget)\s+/i;

const sortPatterns = [
  /\b(?:sort by\s+)?lowest delivered cost\b/i,
  /\bcheapest in stock\b/i,
  /\b(?:sort by\s+)?(?:lowest|cheapest)\s+available\b/i,
  /\b(?:sort by\s+)?(?:best|lowest|cheapest)\s+price(?:\s+first)?\b/i,
  /\b(?:sort by\s+)?(?:lowest|cheapest)\s+first\b/i,
  /\b(?:sort by\s+)?price(?:\s+low to high)?\b/i,
  /\b(?:only show|show me)\s+(?:the\s+)?(?:cheaper|cheapest)(?:\s+(?:ones|options))?(?:\s+first)?\b/i,
  /\b(?:the\s+)?(?:cheaper|cheapest)\s+(?:ones|options)\b/i,
  /\bcheapest\s+first\b/i,
  /\bcheapest\b/i,
  /\bcheaper\b/i,
];
const stockPattern =
  /\b(?:in stock only|only in stock|available now|only available(?: now)?|in stock)\b/i;
const budgetPattern = new RegExp(
  `\\b(?:under|below|up to|less than|no more than|within|max(?:imum)?(?: price)?|budget(?: of)?)\\s+(?:${budgetCurrencyPattern}\\s*)?\\d[\\d,]*(?:\\.\\d+)?(?:\\s*${budgetCurrencyPattern})?\\b`,
  "i",
);

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const country = `(?:${COUNTRIES.flatMap((entry) => [entry.name, entry.code])
  .sort((a, b) => b.length - a.length)
  .map(escapeRegExp)
  .join("|")})`;
const deliveryTo = new RegExp(
  `\\b(?:shipped to|ship to|delivered to|deliver to|shipping to)\\s+${country}(?:\\s+via\\s+${country})?`,
  "i",
);
const deliveryVia = new RegExp(
  `\\b(?:forwarded|delivered) via\\s+${country}`,
  "i",
);
const legacyDelivery =
  /\b(?:shipped to|ship to|delivered to|deliver to|shipping to|forwarded via|delivered via) .+$|\bdelivered$/i;

function clean(value: string) {
  return value.replace(/\s+/g, " ").replace(/^[, ]+|[, ]+$/g, "").trim();
}

export function shoppingQuery(input: string) {
  const raw = input.trim().replace(/\s+/g, " ");
  if (/https?:\/\//i.test(raw)) return { terms: raw, budget: "", delivery: "" };
  let rest = raw;
  let sort = "";
  for (const pattern of sortPatterns) {
    const match = rest.match(pattern)?.[0];
    if (match) {
      sort = match;
      rest = clean(rest.replace(match, " "));
      break;
    }
  }
  const stock = rest.match(stockPattern)?.[0] ?? "";
  if (stock) rest = clean(rest.replace(stock, " "));
  const rangeMatch = rest.match(budgetRangePattern)?.[0]?.trim() ?? "";
  const budget =
    (rangeMatch && !isYearRange(rangeMatch) ? rangeMatch : "") ||
    rest.match(budgetPattern)?.[0] ||
    "";
  if (budget) {
    rest = clean(rest.replace(budget, " "));
    rest = clean(
      rest.replace(/^(?:on|with|for)\s+(?:a\s+|an\s+|the\s+)?/i, ""),
    );
  }
  const delivery =
    rest.match(deliveryTo)?.[0] ??
    rest.match(deliveryVia)?.[0] ??
    rest.match(legacyDelivery)?.[0] ??
    "";
  if (delivery) rest = clean(rest.replace(delivery, " "));
  const terms = clean(
    rest
      .replace(
        /^(?:i(?:'m| am)\s+looking for|i\s+(?:want|need)|find me|show me|looking for|find)\s+(?:a\s+|an\s+|the\s+)?/i,
        "",
      )
      .replace(/^(?:the )?(?:best|top|good|great|recommended)\s+/i, "")
      .replace(pricePreference, ""),
  );
  return {
    terms,
    budget,
    delivery,
    ...(sort ? { sort } : {}),
    ...(stock ? { stockOnly: true } : {}),
  };
}

export function mergeFollowUp(previous: string, next: string) {
  const previousQuery = shoppingQuery(previous);
  const trimmed = next.trim();
  if (!previousQuery.terms || !trimmed) return null;
  const follow = shoppingQuery(trimmed);
  const conditionOnly = /^(?:used|refurbished)(?:\s+only)?$/i.test(trimmed);
  const constrained = !!(
    follow.budget ||
    follow.delivery ||
    follow.sort ||
    follow.stockOnly
  );
  if ((follow.terms && !conditionOnly) || (!constrained && !conditionOnly))
    return null;
  const conditionPattern = /\b(?:used|refurbished)(?:\s+only)?\b/gi;
  const previousCondition =
    previousQuery.terms.match(/\b(?:used|refurbished)(?:\s+only)?\b/i)?.[0] ??
    "";
  const terms = clean(previousQuery.terms.replace(conditionPattern, " "));
  const condition = conditionOnly ? trimmed : previousCondition;
  return clean(
    [
      terms,
      condition,
      follow.sort || previousQuery.sort || "",
      follow.budget || previousQuery.budget || "",
      follow.delivery || previousQuery.delivery || "",
      follow.stockOnly || previousQuery.stockOnly ? "in stock only" : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
}

export function constraintNotice({
  budget,
  delivery,
}: ReturnType<typeof shoppingQuery>) {
  const requested = [budget, delivery].filter(Boolean).join(" · ");
  return requested
    ? `Check offers for: ${requested}. Price and delivery filters haven't been applied.`
    : "";
}

export type PartsIntent = { mode: PartMode; values: Record<string, string> };

export function partsIntent(input: string): PartsIntent | null {
  const text = input.trim().replace(/\s+/g, " ");
  const code = text.match(
    /^(?:oem(?: part number)?[: ]+([a-z0-9][a-z0-9.-]*\d[a-z0-9.-]*)|(\d{7,12}))$/i,
  );
  if (code)
    return { mode: "oem", values: { "OEM part number": code[1] || code[2] } };
  const vehicle = text.match(
    /^(\d{4}) (volvo|toyota|honda|ford|bmw|audi|mercedes-benz|nissan|mazda|hyundai|kia|volkswagen|subaru|tesla|lexus|chevrolet|jeep|porsche|mitsubishi|suzuki) (\S+) (.+)$/i,
  );
  if (!vehicle) return null;
  const [, Year, Make, Model, part] = vehicle;
  const values = { Year, Make, Model, "Part name": part };
  return partQuery("vehicle", values).query
    ? { mode: "vehicle", values }
    : null;
}
