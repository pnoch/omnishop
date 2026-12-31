import { partQuery, type PartMode } from "../ebay-search";

export const pricePreference =
  /^(?:cheap(?:est)?|affordable|low[- ]cost|inexpensive|budget)\s+/i;
export const comparisonSuffix =
  /[, ]+(cheapest in stock|(?:sort by )?lowest delivered cost|(?:sort by )?(?:lowest|cheapest)(?: price)?(?: first)?|(?:sort by )?price(?: low to high)?|(?:only show |show me )?(?:the )?(?:cheaper|cheapest)(?: ones| options)?(?: first)?)$/i;
export function shoppingQuery(input: string) {
  const raw = input.trim().replace(/\s+/g, " ");
  if (/https?:\/\//i.test(raw)) return { terms: raw, budget: "", delivery: "" };
  const budget =
    raw.match(
      /\b(?:under|below|up to|less than|no more than|within|max(?:imum)?(?: price)?|budget(?: of)?)\s+(?:[$฿€£]|(?:usd|thb|eur|gbp)\s*)?\d[\d,]*(?:\.\d+)?(?:\s*(?:baht|usd|thb|eur|gbp|dollars))?\b/i,
    )?.[0] ?? "";
  const rest = raw
    .replace(budget, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(comparisonSuffix, "");
  const delivery =
    rest.match(
      /\b(?:shipped to|ship to|delivered to|deliver to|shipping to|forwarded via|delivered via) .+$|\bdelivered$/i,
    )?.[0] ?? "";
  const terms = rest
    .replace(delivery, "")
    .replace(/^(?:find me|i need|show me|looking for|find) (?:an? |the )?/i, "")
    .replace(/^(?:the )?(?:best|top|good|great|recommended)\s+/i, "")
    .replace(pricePreference, "")
    .trim();
  return { terms, budget, delivery };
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
