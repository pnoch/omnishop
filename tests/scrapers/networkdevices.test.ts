import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { networkdevicesParser } from "../../lib/scrapers/networkdevices";

const FIXTURES_DIR = path.join(__dirname, "../fixtures/scrapers");

describe("Network Devices Parser", () => {
  it("should have correct parser config", () => {
    expect(networkdevicesParser.id).toBe("networkdevices-us");
    expect(networkdevicesParser.baseUrl).toBe("https://networkdevicesinc.com");
    expect(networkdevicesParser.rateLimitMs).toBe(3000);
  });

  it("should build correct search URL", () => {
    const url = networkdevicesParser.buildSearchUrl("hAP ac3");
    expect(url).toBe(
      "https://networkdevicesinc.com/search?q=hAP%20ac3&currency=USD",
    );
  });

  it("should return null for 404 page fixture", () => {
    const fixturePath = path.join(FIXTURES_DIR, "networkdevices-us.html");
    expect(fs.existsSync(fixturePath)).toBe(true);

    const html = fs.readFileSync(fixturePath, "utf-8");
    const result = networkdevicesParser.parsePrice(html);
    expect(result).toBeNull();
  });

  it("should return null for invalid HTML", () => {
    const result = networkdevicesParser.parsePrice(
      "<html><body>No price here</body></html>",
    );
    expect(result).toBeNull();
  });

  it("should extract price, stock status, and currency from valid HTML", () => {
    const html = `<div><span class="price">$899.00</span><span class="stock-status">In Stock</span></div>`;
    const result = networkdevicesParser.parsePrice(html);
    expect(result).not.toBeNull();
    expect(result!.price).toBe(899.0);
    expect(result!.currency).toBe("USD");
    expect(result!.stockStatus).toBe("in_stock");
  });
});

describe("model verification", () => {
  const MODEL = "CRS804-4DDQ-hRM";
  const MATCH_HTML = `<html><body><table><tr class="product">
    <td><span class="price nobr product-price" data-product-price data-price-container>$480.00</span>
    <a class="product-link" href="/p/crs804-4ddq-hrm">MikroTik CRS804-4DDQ-hRM</a></td>
    <td><span class="stock-status availability stock">In Stock</span></td>
  </tr></table></body></html>`;
  const MISMATCH_HTML = MATCH_HTML.replace(
    /crs804-4ddq-hrm/g,
    "crs326-24g-2s-plus",
  ).replace(/CRS804-4DDQ-hRM/g, "CRS326-24G-2S+");

  it("accepts a row that names the requested model", () => {
    const result = networkdevicesParser.parsePrice(MATCH_HTML, MODEL);
    expect(result).not.toBeNull();
    expect(result?.price).toBe(480);
    expect(result?.stockStatus).toBe("in_stock");
  });

  it("returns null when the priced row names a different product", () => {
    expect(networkdevicesParser.parsePrice(MISMATCH_HTML, MODEL)).toBeNull();
  });

  it("ignores verification when no model is passed", () => {
    expect(networkdevicesParser.parsePrice(MISMATCH_HTML)?.price).toBe(480);
  });

  it("reads the Shopify product card for the exact model and reports sold-out stock", () => {
    const html = `<ul class="ndi-collection__grid"><li>
      <div class="ndi-product-card ndi-product-card--soldout">
        <a class="ndi-product-card__overlay-link" href="/products/crs326-24s-2q-rm"></a>
        <div class="ndi-product-card__title-wrap">
          <a class="ndi-product-card__title" href="/products/crs326-24s-2q-rm">Mikrotik CRS326-24S+2Q+RM Switch</a>
        </div>
        <div class="ndi-product-card__prices">
          <span class="ndi-product-card__price">$635.00</span>
        </div>
        <div class="ndi-product-card__actions">
          <a class="ndi-product-card__btn ndi-product-card__btn--cart ndi-product-card__btn--soldout">Sold out</a>
        </div>
      </div>
    </li></ul>`;
    expect(
      networkdevicesParser.parsePrice(
        html,
        "CRS326-24S+2Q+RM",
        "https://networkdevicesinc.com/search?q=CRS326-24S%2B2Q%2BRM&currency=USD",
      ),
    ).toMatchObject({
      price: 635,
      currency: "USD",
      stockStatus: "out_of_stock",
      url: "https://networkdevicesinc.com/products/crs326-24s-2q-rm",
    });
    expect(
      networkdevicesParser.parsePrice(html, "CRS326-24G-2S+RM"),
    ).toBeNull();
  });
});
