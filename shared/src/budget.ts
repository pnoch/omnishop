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

export function isYearRange(budget: string) {
  const range = parseBudgetRange(budget);
  if (!range || range.currency) return false;
  const amounts = budget.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  return (
    amounts.length === 2 &&
    amounts.every(
      (value) =>
        /^(?:19|20)\d{2}$/.test(value) &&
        Number(value) >= 1900 &&
        Number(value) <= 2100,
    )
  );
}

export function parseBudgetRange(budget: string) {
  const text = budget.trim().toLowerCase();
  if (!exactBudgetRangePattern.test(text)) return null;
  const amounts = text.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  if (amounts.length !== 2) return null;
  const units = (text.match(new RegExp(budgetCurrencyPattern, "g")) ?? []).map(
    budgetUnit,
  );
  const currency =
    units.length && units.every((unit) => unit && unit === units[0])
      ? units[0]
      : "";
  const min = Number(amounts[0]!.replaceAll(",", ""));
  const max = Number(amounts[1]!.replaceAll(",", ""));
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) return null;
  return { min, max, currency };
}

const budgetAmount = `\\d[\\d,]*(?:\\.\\d+)?`;
const budgetRangeSeparator = `(?:-|–|to|and)`;
const rangeUnits = `(?:${budgetCurrencyPattern}\\s*)?`;
const keywordRange = `(?:between|from)\\s+${rangeUnits}${budgetAmount}\\s*${budgetRangeSeparator}\\s*${rangeUnits}${budgetAmount}(?:\\s*${budgetCurrencyPattern})?`;
const prefixRange = `${budgetCurrencyPattern}\\s*${budgetAmount}\\s*${budgetRangeSeparator}\\s*${rangeUnits}${budgetAmount}(?:\\s*${budgetCurrencyPattern})?`;
const suffixRange = `${rangeUnits}${budgetAmount}\\s*${budgetRangeSeparator}\\s*${rangeUnits}${budgetAmount}\\s*${budgetCurrencyPattern}`;
const exactRange = `(?:${keywordRange}|${prefixRange}|${suffixRange})`;

export const budgetRangePattern = new RegExp(
  `(?:^|\\s)${exactRange}(?=$|[\\s,.;])`,
  "i",
);
const exactBudgetRangePattern = new RegExp(`^${exactRange}$`, "i");
