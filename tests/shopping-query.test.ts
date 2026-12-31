import { expect, it } from "vitest";
import { PRODUCT_CATALOG, searchCatalog } from "@shared/catalog";
import { shoppingQuery, partsIntent } from "../shared/src/shopping-query";

it.each([
  "CRS326-24S+2Q+RM",
  "CRS326 24S 2Q RM",
  "24 port 10G SFP+ switch under $600",
])("finds the right switch for %s", (q) => {
  expect(searchCatalog(q).map((p) => p.id)).toEqual(["mikrotik-crs326-24s"]);
});
it("shows distinct family variants without mixing in CSS326 or CRS328", () => {
  expect(
    searchCatalog("MikroTik CRS326 shipped to Thailand")
      .map((p) => p.modelNumber)
      .sort(),
  ).toEqual([
    "CRS326-24G-2S+INr2",
    "CRS326-24G-2S+RM",
    "CRS326-24S+2Q+RM",
    "CRS326-4C+20G+2Q+RM",
  ]);
});
it("recognizes manufacturer aliases and distinguishes revisions", () => {
  expect(searchCatalog("hAP ax2")[0]?.modelNumber).toBe("C52iG-5HaxD2HaxD-TC");
  expect(searchCatalog("hAP ax3")[0]?.modelNumber).toBe("C53UiG+5HPaxD2HPaxD");
  expect(searchCatalog("hEX S 2025")[0]?.modelNumber).toBe("E60iUGS");
  expect(
    searchCatalog("16 port 10G SFP+ switch").map((p) => p.modelNumber),
  ).toContain("CRS317-1G-16S+RM");
});
it("keeps price and delivery requirements separate from the model", () => {
  expect(
    shoppingQuery(
      "Find me a CRS326 under ฿20,000 delivered to Thailand via Singapore",
    ),
  ).toEqual({
    terms: "CRS326",
    budget: "under ฿20,000",
    delivery: "delivered to Thailand via Singapore",
  });
  expect(shoppingQuery("WiFi 6 router under 5000 baht").budget).toBe(
    "under 5000 baht",
  );
  expect(
    searchCatalog("WiFi 6 router under 5000 baht").map((p) => p.name),
  ).toContain("MikroTik hAP ax³");
  expect(searchCatalog("under $600")).toEqual([]);
});
it("extracts budget, delivery, sort and stock constraints in any order", () => {
  expect(
    shoppingQuery("wireless headphones cheapest in stock delivered to Thailand"),
  ).toEqual({
    terms: "wireless headphones",
    budget: "",
    delivery: "delivered to Thailand",
    sort: "cheapest in stock",
  });
  expect(
    shoppingQuery("delivered to Thailand wireless headphones cheapest available"),
  ).toEqual({
    terms: "wireless headphones",
    budget: "",
    delivery: "delivered to Thailand",
    sort: "cheapest available",
  });
  expect(
    shoppingQuery("wireless headphones in stock only under USD 150"),
  ).toEqual({
    terms: "wireless headphones",
    budget: "under USD 150",
    delivery: "",
    stockOnly: true,
  });
  expect(shoppingQuery("delivered via Singapore wireless headphones")).toEqual({
    terms: "wireless headphones",
    budget: "",
    delivery: "delivered via Singapore",
  });
  expect(shoppingQuery("wireless headphones best price")).toEqual({
    terms: "wireless headphones",
    budget: "",
    delivery: "",
    sort: "best price",
  });
  expect(shoppingQuery("on a budget of $80 USB-C hub")).toEqual({
    terms: "USB-C hub",
    budget: "budget of $80",
    delivery: "",
  });
  expect(shoppingQuery("i want the best wireless keyboard under $150")).toEqual({
    terms: "wireless keyboard",
    budget: "under $150",
    delivery: "",
  });
  expect(
    shoppingQuery("cheapest in stock wireless headphones delivered to Thailand"),
  ).toEqual({
    terms: "wireless headphones",
    budget: "",
    delivery: "delivered to Thailand",
    sort: "cheapest in stock",
  });
});
it("removes shopping modifiers while keeping budgets and delivery", () => {
  expect(
    shoppingQuery(
      "Show me the best wireless headphones under $150 delivered to Thailand",
    ),
  ).toEqual({
    terms: "wireless headphones",
    budget: "under $150",
    delivery: "delivered to Thailand",
  });
  expect(
    shoppingQuery("Find me a good coffee maker no more than $100"),
  ).toEqual({
    terms: "coffee maker",
    budget: "no more than $100",
    delivery: "",
  });
  expect(shoppingQuery("budget of $80 USB-C hub")).toMatchObject({
    terms: "USB-C hub",
    budget: "budget of $80",
  });
  expect(shoppingQuery("within $90 air fryers").budget).toBe("within $90");
});
it("matches superscripts and protects plus variants", () => {
  expect(searchCatalog("MikroTik CRS326 24S 2Q RM").map((p) => p.id)).toEqual([
    "mikrotik-crs326-24s",
  ]);
  expect(
    searchCatalog(
      "I need a managed switch with 24 SFP+ ports under ฿20,000",
    ).map((p) => p.id),
  ).toEqual(["mikrotik-crs326-24s"]);
  expect(searchCatalog("hAP ax3")[0].name).toBe("MikroTik hAP ax³");
  expect(searchCatalog("U6+").map((p) => p.modelNumber)).toEqual(["U6+"]);
  expect(
    searchCatalog("48 port 10G SFP+ switch").some(
      (p) => p.id === "mikrotik-crs326-24s",
    ),
  ).toBe(false);
});
it("prefills used parts without interpreting a model or URL as a vehicle", () => {
  expect(partsIntent("2017 Volvo XC90 ERAD")).toEqual({
    mode: "vehicle",
    values: { Year: "2017", Make: "Volvo", Model: "XC90", "Part name": "ERAD" },
  });
  expect(partsIntent("36011726")).toEqual({
    mode: "oem",
    values: { "OEM part number": "36011726" },
  });
  expect(partsIntent("OEM AB-12345")?.values["OEM part number"]).toBe(
    "AB-12345",
  );
  for (const q of [
    "CRS326",
    "https://rrr.lt/en/36011726",
    "2021 Apple MacBook Pro",
    "under 20000 baht",
  ])
    expect(partsIntent(q)).toBeNull();
});
it("puts each catalog model first and avoids substituting a different number", () => {
  for (const item of PRODUCT_CATALOG)
    expect(searchCatalog(item.modelNumber)[0]?.id).toBe(item.id);
  expect(searchCatalog("CRS327")).toEqual([]);
});

it("finds Wi-Fi routers across generations without including access points", () => {
  const routers = searchCatalog("WiFi router");
  expect(routers.map((p) => p.name)).toContain("MikroTik hAP ax³");
  expect(routers.some((p) => p.modelNumber === "U6+")).toBe(false);
  expect(routers.some((p) => p.id === "mikrotik-crs326-24s")).toBe(false);
});
