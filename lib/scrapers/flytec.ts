import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import { DistributorParser, ScrapeResult } from "./types";
import {
  fetchWithRateLimit,
  parsePriceFromText,
  findPriceElement,
  inferStockStatus,
  modelMismatch,
} from "./utils";
import { getTaxRate } from "../tax";
import { cardStock, cardUrl, usdCardPrice } from "./storefront-card";

function parseHtml(
  html: string,
  url: string,
  model?: string,
): ScrapeResult | null {
  const $ = cheerio.load(html);

  if (model && $("article.card, li.productCard").length) {
    let cardEl: Element | null = null;
    $("article.card, li.productCard").each((_, el) => {
      if (cardEl) return;
      const $card = $(el);
      const sku = $card
        .find(".card-text--sku")
        .first()
        .text()
        .trim()
        .replace(/^(?:part|sku):\s*/i, "");
      if (sku && sku.toLowerCase() === model.trim().toLowerCase()) cardEl = el;
    });
    if (!cardEl) return null;
    const $card = $(cardEl);
    const current = $card.find("[data-product-price-without-tax]");
    const price = usdCardPrice(
      current.length ? current : $card.find(".price--withoutTax.price-primary"),
    );
    if (!price) return null;
    const action = $card
      .find(
        ".button--cardAdd, .button--disabled, .button--primary, input[type='submit'], input.button",
      )
      .first();
    const actionText = `${action.attr("value") ?? ""} ${action.text()}`;
    const disabled =
      action.hasClass("button--disabled") ||
      action.is("[disabled], [aria-disabled='true']") ||
      /unavailable|sold out/i.test(actionText);
    const stockStatus = disabled
      ? "out_of_stock"
      : cardStock(
          `${$card.find(".card-section--availability").first().text()} ${actionText}`,
        );
    const href = $card
      .find("a.card-figure-link, .card-title a")
      .first()
      .attr("href");
    return {
      price,
      currency: "USD",
      stockStatus,
      url: cardUrl(href, url, "flyteccomputers.com"),
      taxRate: getTaxRate("United States"),
    };
  }

  const $price = findPriceElement(
    $,
    "[data-product-price-without-tax], .price--withoutTax.price-primary, .price-section--withoutTax, .price",
    model,
  );
  if (!$price || $price.length === 0) return null;
  const price = parsePriceFromText($price.text());
  if (!price) return null;
  if (modelMismatch($price, model)) return null;

  const stockText = $(
    ".card-section--availability, .button--disabled, .stock-status",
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

export const flytecParser: DistributorParser = {
  id: "flytec-us",
  baseUrl: "https://flyteccomputers.com",
  buildSearchUrl: (model) =>
    `https://flyteccomputers.com/search.php?search_query=${encodeURIComponent(model)}`,
  parsePrice: (html, model, url) =>
    parseHtml(html, url ?? "https://flyteccomputers.com", model),
  rateLimitMs: 3000,
};

export async function scrapeFlytec(
  model: string,
): Promise<ScrapeResult | null> {
  try {
    const url = flytecParser.buildSearchUrl(model);
    const html = await fetchWithRateLimit(url, flytecParser.rateLimitMs);
    return parseHtml(html, url, model);
  } catch {
    return null;
  }
}
