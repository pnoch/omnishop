import { it, expect } from "vitest";
import { duxtelParser as au } from "../../lib/scrapers/duxtel";
import { linitxParser as uk } from "../../lib/scrapers/linitx";
const model = "CRS326-24S+2Q+RM";
const url = "https://store.duxtel.com/crs326_24s_2q_rm";
const row = (title: string, price: number) =>
  `<div class="pure-g"><p class="title"><a href="/product/switch/16127">${title}</a></p><span class="stock">11 In Stock</span><span class="price">£${price}</span></div>`;
it("uses the family when LinITX strips plus signs and checks exact punctuation", () => {
  expect(uk.buildSearchUrl(model)).toBe(
    "https://linitx.com/search.php?keywords=CRS326",
  );
  const decoys =
    row(model.replaceAll("+", "-"), 3) +
    row(model + "-R2", 4) +
    row("UI CARE for " + model, 5);
  expect(
    uk.parsePrice(
      `<div id="results">${decoys}${row("Switch - " + model, 479.99)}</div>`,
      model,
    ),
  ).toMatchObject({ price: 479.99, stockStatus: "in_stock" });
  expect(uk.parsePrice(`<div id="results">${decoys}</div>`, model)).toBeNull();
});
const card = (href: string, title = model) =>
  `<div class="product-thumb"><h4><a href="${href}">${title}</a></h4><span class="price">$1,035.00</span></div>`;
it("follows only one unambiguous exact Australian product page", () => {
  expect(
    au.resolveProductUrl?.(
      card("/other", "CRS326") + card(url + "?search=x"),
      model,
    ),
  ).toBe(url);
  for (const html of [
    card("https://other.test/item"),
    card("/account/login"),
    card(url) + card("/other"),
    card(url, model + "-R2"),
  ])
    expect(au.resolveProductUrl?.(html, model)).toBeNull();
  expect(au.parsePrice(card(url, model + "-R2"), model)).toBeNull();
});
const detail = `<section><ul><li>Product Code: ${model}</li></ul><table><thead><tr><th>Qty</th><th>1</th><th>5</th></tr></thead><tbody><tr><th>Inc.</th><td>$1,035.00</td><td>$932.05</td></tr></tbody></table><table><tr><td>Availability:</td><td>In Stock Now!</td></tr></table></section>`;
it("reads single-unit tax-inclusive pricing and explicit availability from matching detail only", () => {
  expect(au.parsePrice(detail + detail, model, url)).toMatchObject({
    price: 1035,
    currency: "AUD",
    stockStatus: "in_stock",
    url,
  });
  expect(
    au.parsePrice(
      detail.replace("In Stock Now!", "Check with seller"),
      model,
      url,
    )?.stockStatus,
  ).toBe("unknown");
  for (const bad of [
    detail.replace(model, model + "r2"),
    detail.replace(">1<", ">2<"),
    detail + detail.replace("1,035", "1,030"),
    detail + detail.replace("In Stock Now!", "Out of Stock"),
    card(url, "other"),
  ])
    expect(au.parsePrice(bad, model, url)).toBeNull();
});
it.each([
  detail.replace("<td>$1,035.00</td>", ""),
  detail +
    detail
      .replace("Availability:", "AVAILABILITY:")
      .replace("In Stock Now!", "Out of Stock"),
  detail + detail.replace("Inc.", "INC.").replace("1,035", "1,030"),
])(
  "rejects malformed or contradictory quantity and stock tables %#",
  (html) => {
    expect(au.parsePrice(html, model, url)).toBeNull();
  },
);
it("never treats zero units as available", () => {
  expect(
    au.parsePrice(detail.replace("In Stock Now!", "0 In Stock"), model, url)
      ?.stockStatus,
  ).toBe("out_of_stock");
});
it.each([
  model + " replacement fan",
  model + " R2",
  "Replacement fan for " + model,
])("rejects accessory or revision %s", (title) => {
  expect(
    uk.parsePrice(`<div id="results">${row(title, 5)}</div>`, model),
  ).toBeNull();
});
