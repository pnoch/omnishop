import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { DistributorParser, ScrapeResult } from "./types";
import {
  fetchWithParser,
  parsePriceFromText,
  findPriceElement,
  inferStockStatus,
  modelMismatch,
  matchesModel,
} from "./utils";
import { getTaxRate } from "../tax";

function parsePrestaCard(
  $: cheerio.CheerioAPI,
  url: string,
  model?: string,
): ScrapeResult | null {
  let cardEl: Element | null = null;
  $("article.product-miniature").each((_, el) => {
    if (cardEl) return;
    const $card = $(el);
    const sku = $card.attr("data-sap-id-product")?.trim() ?? "";
    if (sku ? matchesModel(sku, model ?? "") : !model)
      cardEl = el;
  });
  if (!cardEl) return null;
  const $card = $(cardEl);
  const $price = $card.find(".product-miniature__price").first();
  if (!$price.length) return null;
  const price = parsePriceFromText($price.text());
  if (!price) return null;
  const stockText = $card
    .find(".js-sap-stock-total, .ps-sap-stock")
    .first()
    .text();
  const href = $card.find("a.product-miniature__link").first().attr("href");
  let productUrl = url;
  try {
    if (href) productUrl = new URL(href, url).toString();
  } catch {
    // Keep the search URL when the card link is unreadable.
  }
  return {
    price,
    currency: "USD",
    stockStatus: inferStockStatus(stockText),
    url: productUrl,
    taxRate: getTaxRate("United States"),
  };
}

function parseHtml(
  html: string,
  url: string,
  model?: string,
): ScrapeResult | null {
  const $ = cheerio.load(html);

  if ($("article.product-miniature").length > 0)
    return parsePrestaCard($, url, model);

  // Price-only selectors. Do NOT include product *link* elements or the bare
  // `.nobr` class here: on Winncom `.nobr itcode` is the model-code cell, so
  // either would make parsePriceFromText extract the model number as the price
  // (e.g. "CRS804-4DDQ-hRM" -> 804).
  const $price = findPriceElement(
    $,
    ".product-price, [data-product-price], [data-price-container], .price, td:contains('Sale Price')",
    model,
  );
  if (!$price || $price.length === 0) return null;
  const price = parsePriceFromText($price.text());
  if (!price) return null;
  if (modelMismatch($price, model)) return null;

  const stockText = $(
    ".stock, .availability, .stock-status, td:contains('In Stock')",
  )
    .first()
    .text();
  const stockStatus = inferStockStatus(stockText);

  return {
    price,
    currency: "USD",
    stockStatus,
    url,
    taxRate: getTaxRate("United States"),
  };
}

export const winncomParser: DistributorParser = {
  id: "winncom-us",
  baseUrl: "https://winncom.com",
  buildSearchUrl: (model) =>
    `https://winncom.com/en/search?q=${encodeURIComponent(model)}`,
  parsePrice: (html, model, url) => parseHtml(html, url ?? "https://winncom.com", model),
  rateLimitMs: 3000,
  useBrowser: true,
  browserOptions: {
    waitForSelector: ".product-link, .price",
  },
};

export async function scrapeWinncom(
  model: string,
): Promise<ScrapeResult | null> {
  try {
    const url = winncomParser.buildSearchUrl(model);
    const html = await fetchWithParser(winncomParser, url);
    return parseHtml(html, url, model);
  } catch {
    return null;
  }
}
