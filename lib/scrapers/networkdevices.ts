import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { DistributorParser, ScrapeResult } from "./types";
import {
  fetchWithParser,
  findPriceElement,
  inferStockStatus,
  modelMismatch,
} from "./utils";
import { getTaxRate } from "../tax";
import {
  cardStock,
  cardTitleMatches,
  cardUrl,
  usdCardPrice,
} from "./storefront-card";

function parseShopifyCard(
  $: cheerio.CheerioAPI,
  url: string,
  model?: string,
): ScrapeResult | null {
  let cardEl: Element | null = null;
  $(".ndi-product-card").each((_, el) => {
    if (cardEl) return;
    const $card = $(el);
    const title = $card.find(".ndi-product-card__title").first().text().trim();
    const sku = (
      $card.attr("data-quote-sku") ??
      $card.find("[data-quote-sku]").attr("data-quote-sku")
    )
      ?.trim()
      .toLowerCase();
    const requested = model?.trim().toLowerCase();
    if (requested && sku && sku !== requested && sku !== `${requested}-new`)
      return;
    if (!model || cardTitleMatches(title, model)) cardEl = el;
  });
  if (!cardEl) return null;
  const $card = $(cardEl);
  const price = usdCardPrice($card.find(".ndi-product-card__price"));
  if (!price) return null;
  const soldOut =
    $card.hasClass("ndi-product-card--soldout") ||
    $card.find(".ndi-product-card__btn--soldout").length > 0;
  const stockStatus = soldOut
    ? "out_of_stock"
    : cardStock($card.find(".ndi-product-card__actions").text());
  const href =
    $card.find(".ndi-product-card__title").first().attr("href") ??
    $card.find(".ndi-product-card__overlay-link").first().attr("href");
  return {
    price,
    currency: "USD",
    stockStatus,
    url: cardUrl(href, url, "networkdevicesinc.com"),
    taxRate: getTaxRate("United States"),
  };
}

function parseHtml(
  html: string,
  url: string,
  model?: string,
): ScrapeResult | null {
  const active = html.match(
    /Shopify\.currency\s*=\s*\{[^}]*?["']active["']\s*:\s*["']([^"']+)["']/i,
  )?.[1];
  if (active && active.toUpperCase() !== "USD") return null;
  const $ = cheerio.load(html);

  if ($(".ndi-product-card").length > 0) return parseShopifyCard($, url, model);

  const $price = findPriceElement(
    $,
    ".product-price, .price, [data-product-price]",
    model,
  );
  if (!$price || $price.length === 0) return null;
  const price = usdCardPrice($price);
  if (!price) return null;
  if (modelMismatch($price, model)) return null;

  const stockText = $(".stock-status, .availability, .product-stock")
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

export const networkdevicesParser: DistributorParser = {
  id: "networkdevices-us",
  baseUrl: "https://networkdevicesinc.com",
  buildSearchUrl: (model) =>
    `https://networkdevicesinc.com/search?q=${encodeURIComponent(model)}&currency=USD`,
  parsePrice: (html, model, url) =>
    parseHtml(html, url ?? "https://networkdevicesinc.com", model),
  rateLimitMs: 3000,
  useBrowser: true,
  browserOptions: {
    waitForSelector: ".product-price, .price",
  },
};

export async function scrapeNetworkDevices(
  model: string,
): Promise<ScrapeResult | null> {
  try {
    const url = networkdevicesParser.buildSearchUrl(model);
    const html = await fetchWithParser(networkdevicesParser, url);
    return parseHtml(html, url, model);
  } catch {
    return null;
  }
}
