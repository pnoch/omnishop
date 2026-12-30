import type { Cheerio } from "cheerio";
import type { Element } from "domhandler";
import { inferStockStatus, parsePriceFromText } from "./price-parse";
import { titleMatchesModel } from "./model-match";

export function cardTitleMatches(title: string, model: string) {
  const code = model.trim().toLowerCase();
  if (!code || !titleMatchesModel(title, code)) return false;
  const words = title.toLowerCase().replace(/[\s,;:()[\]]+/g, " ");
  return ` ${words} `.includes(` ${code} `);
}

export function cardStock(text: string) {
  return /\b(?:0\s*(?:units?\s*)?(?:in stock|available)|(?:stock|available|qty|quantity)\s*:?\s*0)\b|^\s*0\s*$/i.test(
    text,
  )
    ? "out_of_stock"
    : inferStockStatus(text);
}

export function usdCardPrice(prices: Cheerio<Element>) {
  const old =
    "s, del, strike, .price--rrp, .price--non-sale, .price-section--strike, .market-price, .regular-price, .old-price, .ndi-product-card__price--compare";
  const current = prices.filter((i) => !prices.eq(i).closest(old).length);
  if (current.length !== 1) return null;
  const amount = current.text().trim();
  if (
    !/^(?:US\$|USD\s*\$?|\$)\s*(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+)(?:[.,]\d{2})?(?:\s+USD)?$/i.test(
      amount,
    )
  )
    return null;
  return parsePriceFromText(amount);
}

export function cardUrl(
  href: string | undefined,
  fallback: string,
  host: string,
) {
  if (!href?.trim()) return fallback;
  try {
    const url = new URL(href, `https://${host}`);
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (url.hostname === host || url.hostname === `www.${host}`)
    )
      return url.href;
  } catch {
    return fallback;
  }
  return fallback;
}
