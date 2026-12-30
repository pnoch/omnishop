import { expect, it } from "vitest";
import { flytecParser } from "../../lib/scrapers/flytec";
import { networkdevicesParser } from "../../lib/scrapers/networkdevices";
import { winncomParser } from "../../lib/scrapers/winncom";
import { rocnocParser } from "../../lib/scrapers/rocnoc";

const model = "U7-Pro";
const flytec = (sku: string, price: string) => `<article class="card">
  <p class="card-text--sku">Part: ${sku}</p><h4 class="card-title">Power supply for U7-Pro</h4>
  <a class="card-figure-link" href="javascript:alert(1)"></a>
  <span class="price price--rrp">$399</span>${price}</article>`;
const current = "<span data-product-price-without-tax>$199</span>";
it("ignores struck prices and rejects competing current prices", () => {
  expect(
    flytecParser.parsePrice(flytec(model, `<del>${current}</del>`), model),
  ).toBeNull();
  expect(
    flytecParser.parsePrice(
      flytec(model, current + current.replace("199", "299")),
      model,
    ),
  ).toBeNull();
});
it("treats a zero stock count as stronger evidence than the cart action", () => {
  const html = flytec(
    model,
    current +
      `<div class="card-section--availability">0 available</div><button class="button--cardAdd">Add to cart</button>`,
  );
  expect(flytecParser.parsePrice(html, model)?.stockStatus).toBe(
    "out_of_stock",
  );
});
it.each(["PSU", "U7-Pro-Wall"])(
  "rejects Flytec SKU %s even when the title mentions the model",
  (sku) => {
    expect(flytecParser.parsePrice(flytec(sku, current), model)).toBeNull();
  },
);
it("skips MSRP and untrusted links", () => {
  expect(flytecParser.parsePrice(flytec(model, current), model)).toMatchObject({
    price: 199,
    url: flytecParser.baseUrl,
  });
});
it("does not substitute MSRP when the sale price is missing", () => {
  expect(flytecParser.parsePrice(flytec(model, ""), model)).toBeNull();
});
const ndi = (
  sku: string,
  price: string,
) => `<div class="ndi-product-card ndi-product-card--soldout">
  <a class="ndi-product-card__title" href="//other.example/p">Ubiquiti U7-Pro</a>
  <button data-quote-sku="${sku}"></button><span class="ndi-product-card__price">${price}</span></div>`;
it.each(["฿6,900.00", "CA$299", "199", "$199 CAD", "$199 - $299", "$1,200,00"])(
  "rejects ambiguous USD card price %s",
  (price) => {
    expect(
      networkdevicesParser.parsePrice(ndi(model, price), model),
    ).toBeNull();
  },
);
it("honors Shopify active currency even with a dollar symbol", () => {
  expect(
    networkdevicesParser.parsePrice(
      `<script>Shopify.currency = {"active":"CAD"};</script>${ndi(model, "$199")}`,
      model,
    ),
  ).toBeNull();
});
it("checks the Shopify SKU before trusting the title", () => {
  expect(
    networkdevicesParser.parsePrice(ndi("U7-Pro-Wall-NEW", "$199"), model),
  ).toBeNull();
});
it.each([
  ["U7-Pro", "U7-Pro-V2"],
  ["U6+", "U6"],
  ["U6", "U6+"],
])(
  "preserves %s punctuation and suffixes when only the title is available",
  (requested, actual) => {
    const html = ndi("", "$199").replace(model, actual);
    expect(networkdevicesParser.parsePrice(html, requested)).toBeNull();
  },
);
it("accepts NEW inventory but keeps the sold-out flag and safe URL", () => {
  expect(
    networkdevicesParser.parsePrice(ndi("U7-Pro-NEW", "$199"), model),
  ).toMatchObject({
    price: 199,
    stockStatus: "out_of_stock",
    url: networkdevicesParser.baseUrl,
  });
});
const miniature = (
  sku: string,
  total: string,
) => `<article class="product-miniature" data-sap-id-product="${sku}">
  <span class="product-miniature__price">$199,00</span><div class="ps-sap-stock">
  <span class="js-sap-stock-total">${total}</span>9 In Stock</div></article>`;
it("rejects Winncom variant suffixes", () => {
  expect(
    winncomParser.parsePrice(miniature("U7-Pro-Max", "1 In Stock"), model),
  ).toBeNull();
});
it.each([
  ["0 In Stock", "out_of_stock"],
  ["Call for availability", "unknown"],
])("uses the aggregate %s over warehouse text", (total, status) => {
  expect(
    winncomParser.parsePrice(miniature(model, total), model)?.stockStatus,
  ).toBe(status);
});
const matrix = `<table class="products-table"><tr><td><a class="product-title">Adapter for U7-Pro</a></td><td><a class="product-title">U7-Pro</a></td></tr>
  <tr><td><div class="sku">SKU: PSU</div></td><td><div class="sku">SKU: U7-Pro</div></td></tr>
  <tr><td class="product-cell-price"><span class="price">$20</span></td><td class="product-cell-price"><script>products_data[933].quantity = 0;</script><span class="price">$199</span></td></tr></table>`;
it("selects the ROC-NOC SKU column even when the accessory comes first", () => {
  expect(rocnocParser.parsePrice(matrix, model)).toMatchObject({
    price: 199,
    stockStatus: "out_of_stock",
  });
});
it("never uses a matrix script number as a missing price", () => {
  expect(rocnocParser.parsePrice(matrix.replace("$199", ""), model)).toBeNull();
});
