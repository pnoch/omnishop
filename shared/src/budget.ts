import { CURRENCIES } from "./currency";

export const budgetSymbols: Record<string, string> = {
  $: "",
  "£": "GBP",
  "€": "EUR",
  "฿": "THB",
  "¥": "",
  "₹": "INR",
  "₩": "KRW",
  "₺": "TRY",
  "₴": "UAH",
  "₦": "NGN",
  "₱": "PHP",
  "₪": "ILS",
  "₫": "VND",
  "៛": "KHR",
  "৳": "BDT",
};

export const budgetWords: Record<string, string> = {
  baht: "THB",
  dollars: "",
  euro: "EUR",
  euros: "EUR",
  pound: "GBP",
  pounds: "GBP",
  yen: "JPY",
  won: "KRW",
};

export const budgetAliases: Record<string, string> = {
  ...budgetWords,
  ...budgetSymbols,
};

export const budgetUnits = [
  ...new Set([
    ...CURRENCIES.map((code) => code.toLowerCase()),
    ...Object.keys(budgetWords),
  ]),
].sort((a, b) => b.length - a.length);

function escapeCharClass(value: string) {
  return value.replace(/[\\\]^/-]/g, "\\$&");
}

const symbols = Object.keys(budgetSymbols).map(escapeCharClass).join("");

export const budgetCurrencyPattern = `(?:${budgetUnits.join("|")}|[${symbols}])`;

export function budgetUnit(value: string | undefined) {
  if (!value) return "";
  const lower = value.toLowerCase();
  if (lower in budgetAliases) return budgetAliases[lower];
  return value.toUpperCase();
}

const rangePattern = new RegExp(
  `^(?:between\\s+|from\\s+)?(${budgetCurrencyPattern})?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d+)?)\\s*(?:-|–|to|and)\\s*(${budgetCurrencyPattern})?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d+)?)\\s*(${budgetCurrencyPattern})?$`,
);

export function parseBudgetRange(budget: string) {
  const match = budget.trim().toLowerCase().match(rangePattern);
  if (!match) return null;
  const [, prefix, first, middle, second, suffix] = match;
  const raw = [prefix, middle, suffix].filter((value): value is string => !!value);
  const units = raw.map(budgetUnit);
  const currency =
    units.length && units.every((unit) => unit && unit === units[0])
      ? units[0]
      : "";
  const min = Number(first!.replaceAll(",", ""));
  const max = Number(second!.replaceAll(",", ""));
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) return null;
  return { min, max, currency };
}

export const budgetRangePattern = new RegExp(
  `\\b(?:(?:between|from)\\s+)?(?:${budgetCurrencyPattern}\\s*)?\\d[\\d,]*(?:\\.\\d+)?\\s*(?:-|–|to|and)\\s*(?:${budgetCurrencyPattern}\\s*)?\\d[\\d,]*(?:\\.\\d+)?(?:\\s*${budgetCurrencyPattern})?\\b`,
  "i",
);
