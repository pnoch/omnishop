import * as cheerio from "cheerio";
import { DistributorParser, ScrapeResult } from "./types";
import {
  fetchWithRateLimit,
  parsePriceFromText,
  findPriceElement,
  inferStockStatus,
  modelMismatch,
} from "./utils";
import { getTaxRate } from "../tax";

const baseUrl = "https://store.duxtel.com";
function productUrl($: cheerio.CheerioAPI, model: string) {
  const links = new Set<string>();
  for (const node of $(".product-thumb h4 a").toArray()) {
    const a = $(node);
    if (a.text().trim().toUpperCase() !== model.toUpperCase()) continue;
    const href = a.attr("href");
    if (!href || !URL.canParse(href, baseUrl)) return null;
    const url = new URL(href, baseUrl);
    if (
      url.origin !== baseUrl ||
      url.username ||
      url.password ||
      !/^\/[a-z0-9_-]+$/i.test(url.pathname)
    )
      return null;
    links.add(baseUrl + url.pathname);
  }
  return links.size === 1 ? [...links][0] : null;
}

function detailOffer(
  $: cheerio.CheerioAPI,
  model: string,
  url: string,
): ScrapeResult | null {
  const codes = $("li")
    .toArray()
    .map((n) => $(n).text().trim())
    .filter((text) => /^Product Code:/i.test(text));
  if (
    !codes.length ||
    codes.some(
      (text) =>
        text.slice("Product Code:".length).trim().toUpperCase() !==
        model.toUpperCase(),
    )
  )
    return null;
  // Mobile and desktop tables coexist. Only accept consistent quantity-one prices.
  const prices = new Set<number>();
  const states = new Set<ScrapeResult["stockStatus"]>();
  for (const tr of $("tr").toArray()) {
    const row = $(tr);
    if (/^availability:$/i.test(row.children("td").first().text().trim())) {
      const stock = row.children("td").eq(1).text().trim();
      states.add(
        /^0\s+(?:units?\s+)?in stock\b/i.test(stock)
          ? "out_of_stock"
          : inferStockStatus(stock),
      );
    }
    if (!/^inc\.$/i.test(row.children("th").first().text().trim())) continue;
    const headings = row
      .closest("table")
      .find("thead tr")
      .first()
      .children("th");
    if (
      headings.first().text().trim().toLowerCase() !== "qty" ||
      headings.length !== row.children().length ||
      headings.add(row.children()).is("[colspan], [rowspan]")
    )
      return null;
    for (const [index, th] of headings.toArray().entries()) {
      if ($(th).text().trim() !== "1") continue;
      const text = row.children().eq(index).text().trim();
      if (!/^\$(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2}$/.test(text)) return null;
      const price = parsePriceFromText(text);
      if (!price) return null;
      prices.add(price);
    }
  }
  if (prices.size !== 1 || states.size > 1) return null;
  return {
    price: [...prices][0],
    currency: "AUD",
    url,
    stockStatus: [...states][0] ?? "unknown",
    taxRate: getTaxRate("Australia"),
  };
}

function parseHtml(
  html: string,
  url: string,
  model?: string,
): ScrapeResult | null {
  const $ = cheerio.load(html);
  if (
    model &&
    ((url.startsWith(baseUrl + "/") &&
      !url.startsWith(baseUrl + "/index.php?")) ||
      $('li:contains("Product Code:")').length)
  )
    return detailOffer($, model, url);
  if (model && $(".product-thumb").length) {
    const link = productUrl($, model);
    if (!link) return null;
    const cards = $(".product-thumb h4 a")
      .filter(
        (_, a) => $(a).text().trim().toUpperCase() === model.toUpperCase(),
      )
      .closest(".product-thumb");
    if (cards.length !== 1) return null;
    const price = parsePriceFromText(cards.find(".price").first().text());
    return price
      ? {
          price,
          currency: "AUD",
          url: link,
          stockStatus: "unknown",
          taxRate: getTaxRate("Australia"),
        }
      : null;
  }

  const $price = findPriceElement(
    $,
    ".product-price, .price, [data-product-price]",
    model,
  );
  if (!$price || $price.length === 0) return null;
  const price = parsePriceFromText($price.text());
  if (!price) return null;
  if (modelMismatch($price, model)) return null;

  const stockText = $(".stock-status, .availability, .product-stock")
    .first()
    .text();
  const stockStatus = inferStockStatus(stockText);

  return {
    price,
    currency: "AUD",
    stockStatus,
    url,
    taxRate: getTaxRate("Australia"),
  };
}

export const duxtelParser: DistributorParser = {
  id: "duxtel-au",
  baseUrl,
  resolveProductUrl: (html, model) => productUrl(cheerio.load(html), model),
  buildSearchUrl: (model) =>
    `https://store.duxtel.com/index.php?route=product/search&search=${encodeURIComponent(model)}`,
  parsePrice: (html, model, url) =>
    parseHtml(html, url ?? "https://store.duxtel.com", model),
  rateLimitMs: 3000,
};

export async function scrapeDuxtel(
  model: string,
): Promise<ScrapeResult | null> {
  try {
    const url = duxtelParser.buildSearchUrl(model);
    const html = await fetchWithRateLimit(url, duxtelParser.rateLimitMs);
    return parseHtml(html, url, model);
  } catch {
    return null;
  }
}
