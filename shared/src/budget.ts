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
