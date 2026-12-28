import { describe, expect, it } from "vitest";
import {
  compareRoutes,
  deliveryInfo,
  filterDelivery,
  parseAmount,
} from "../lib/delivery-routes";
import {
  computeLandedCost,
  rankByLandedCost,
  regionForCountry,
  resolveShipping,
} from "../lib/landed-cost";
import type { Distributor, DistributorListing } from "../lib/types";

function dist(overrides: Partial<Distributor> = {}): Distributor {
  return {
    id: "d1",
    name: "D1",
    currency: "USD",
    country: "Malaysia",
    countryCode: "MY",
    region: "Asia-Pacific",
    website: "https://d1.test",
    paymentMethods: [],
    taxMode: "none",
    shippingCosts: { TH: 38, "Asia-Pacific": 15, Europe: 40 },
    ...overrides,
  } as Distributor;
}

describe("resolveShipping", () => {
  it("prefers an explicit country rate", () => {
    expect(resolveShipping(dist(), "TH")).toBe(38);
  });

  it("falls back to the distributor's region for the country", () => {
    // SG has no explicit rate; SG is in Asia-Pacific.
    expect(resolveShipping(dist(), "SG")).toBe(15);
  });

  it("returns null when neither country nor region is known", () => {
    expect(resolveShipping(dist({ shippingCosts: {} }), "TH")).toBeNull();
  });

  it("returns null when the distributor has no shipping table", () => {
    expect(
      resolveShipping(dist({ shippingCosts: undefined }), "TH"),
    ).toBeNull();
  });

  it("returns null for a country absent from the region map", () => {
    expect(regionForCountry("XX")).toBeNull();
    expect(resolveShipping(dist(), "XX")).toBeNull();
  });

  it("is prototype-safe for a country code like toString", () => {
    expect(regionForCountry("toString")).toBeNull();
    expect(resolveShipping(dist(), "toString")).toBeNull();
  });
});

function listing(
  overrides: Partial<DistributorListing> = {},
): DistributorListing {
  return {
    distributorId: "d1",
    productId: "p1",
    price: 100,
    currency: "USD",
    stockStatus: "in_stock",
    url: "",
    lastChecked: "2026-01-01T00:00:00.000Z",
    priceHistory: [],
    ...overrides,
  } as DistributorListing;
}

const dest = { countryCode: "TH", currency: "USD" };

describe("delivery routes for one parcel", () => {
  it("shows a seller with a saved quote under the correct delivery filter", () => {
    const offer = listing({ distributorId: "ebay-us" });
    const home = {
      ...dest,
      parcelEstimates: {
        '["TH","USD","p1"]': {
          weight: "",
          quotes: {},
          sellerQuotes: { "ebay-us:TH": "0" },
        },
      },
    };
    expect(
      filterDelivery([offer], { ...home, deliveryFilter: "direct" }),
    ).toEqual([offer]);
  });
  it("fills an unknown seller rate, includes it in duty and rejects invalid amounts", () => {
    const distributor = dist({ shippingCosts: {} });
    const route = (amount: string) =>
      compareRoutes(
        [{ listing: listing(), distributor }],
        dest,
        { includeImportEstimate: true },
        [],
        "",
        {},
        { [`${distributor.id}:TH`]: amount },
      )[0];
    expect(route("10").total).toBeCloseTo(123.2);
    expect(route("-1").total).toBeNull();
    expect(route("").total).toBeNull();
  });
  it("keeps unknown stores visible worldwide and distinguishes them from explicit restrictions", () => {
    const unknown = listing({ distributorId: "unknown-store" });
    expect(filterDelivery([unknown], dest)).toEqual([unknown]);
    expect(
      filterDelivery([unknown], { ...dest, deliveryFilter: "direct" }),
    ).toEqual([]);
    expect(deliveryInfo(dist({ shippingCosts: {} }), dest).label).toBe(
      "Check shipping",
    );
    const restricted = dist({ shipsOnlyTo: ["SG"] });
    expect(deliveryInfo(restricted, dest).label).toContain(
      "SG only · Add a forwarder",
    );
    expect(
      deliveryInfo(restricted, { ...dest, forwarders: [sg] }),
    ).toMatchObject({ direct: false, forwarding: true });
    expect(
      deliveryInfo(
        { ...restricted, forwardingProhibited: true },
        { ...dest, forwarders: [sg] },
      ).forwarding,
    ).toBe(false);
  });
  it("honors explicit delivery limits over regional prices, including a forwarding ban", () => {
    const restricted = { ...dist(), shipsOnlyTo: ["SG"] };
    const routes = (distributor: Distributor) =>
      compareRoutes(
        [{ listing: listing(), distributor }],
        dest,
        {},
        [sg],
        "2",
        {},
      );
    expect(routes(restricted).map((r) => r.total)).toEqual([123, null]);
    expect(
      routes({ ...restricted, forwardingProhibited: true }).map((r) => r.total),
    ).toEqual([null, null]);
  });
  const sg = { country: "SG", currency: "USD", flat: 4, perKg: 2 };
  const seller = { listing: listing(), distributor: dist() };
  it("converts saved fees and skips import charges on domestic warehouse delivery", () => {
    const rows = compareRoutes(
      [seller],
      dest,
      { includeImportEstimate: true, category: "Router" },
      [{ country: "MY", currency: "THB", flat: 345 }],
      "",
      {},
    );
    expect(rows[0].total).toBeCloseTo(125 * 1.07);
  });
  it("ranks direct, flat and weight routes by complete cost", () => {
    const rows = compareRoutes(
      [seller],
      dest,
      {},
      [sg, { ...sg, country: "MY", perKg: 0 }],
      "2",
      {},
    );
    expect(rows.map((r) => [r.via, r.total])).toEqual([
      ["MY", 119],
      ["SG", 123],
      [null, 138],
    ]);
  });
  it("keeps missing weights, rates and unavailable shipping out of rankings", () => {
    const rows = compareRoutes(
      [seller],
      dest,
      {},
      [sg, { country: "MY", currency: "USD" }],
      "",
      {},
    );
    expect(rows.map((r) => r.total)).toEqual([138, null, null]);
    const noDirect = {
      ...seller,
      distributor: dist({ shippingCosts: { SG: 5 } }),
    };
    expect(
      compareRoutes([noDirect], dest, {}, [sg], "", { SG: "0" }).map(
        (r) => r.total,
      ),
    ).toEqual([105, null]);
  });
  it("uses a manual quote instead of the saved fee and estimates final imports separately", () => {
    const rows = compareRoutes(
      [seller],
      dest,
      { includeImportEstimate: true, category: "Router" },
      [sg],
      "5",
      { SG: "5" },
    );
    expect(rows[0].total).toBeCloseTo(115 * 1.09 + 5 + 120 * 0.07);
    expect(rows[1].total).toBeCloseTo(138 * 1.07);
  });
  it("does not rank unavailable stock, repeated destinations, or invalid quotes", () => {
    const sellers = [
      seller,
      {
        ...seller,
        listing: listing({ stockStatus: "out_of_stock", price: 1 }),
      },
    ];
    expect(
      compareRoutes(
        sellers,
        dest,
        {},
        [sg, sg, { ...sg, country: "TH" }],
        "2",
        { SG: "-1" },
      ).map((r) => r.total),
    ).toEqual([138, null]);
    expect(
      ["", "-2", "NaN", "1e3", "1.2.3", "1,5", "0"].map(parseAmount),
    ).toEqual([null, null, null, null, null, 1.5, 0]);
  });
});

describe("computeLandedCost", () => {
  it("adds shipping for an export-exempt store and no store tax", () => {
    const d = dist({ taxMode: "export-exempt" });
    const r = computeLandedCost(listing(), d, dest, {});
    expect(r).not.toBeNull();
    expect(r!.shipping).toBe(38);
    expect(r!.storeTax).toBe(0);
    expect(r!.total).toBe(138);
  });

  it("adds the listing taxRate for an origin-tax store", () => {
    const d = dist({ taxMode: "origin" });
    const r = computeLandedCost(listing({ taxRate: 0.24 }), d, dest, {});
    expect(r!.storeTax).toBeCloseTo(24, 5);
    expect(r!.total).toBeCloseTo(162, 5);
  });

  it("adds destination VAT for a destination-tax store", () => {
    const d = dist({ taxMode: "destination" });
    const r = computeLandedCost(listing(), d, dest, {});
    // TH VAT 7% on 100 = 7
    expect(r!.storeTax).toBeCloseTo(7, 5);
  });

  it("adds nothing for a none-tax store", () => {
    const d = dist({ taxMode: "none" });
    const r = computeLandedCost(listing(), d, dest, {});
    expect(r!.storeTax).toBe(0);
  });

  it("zeroes all tax when the buyer is tax-exempt", () => {
    const d = dist({ taxMode: "origin" });
    const r = computeLandedCost(listing({ taxRate: 0.24 }), d, dest, {
      taxExempt: true,
    });
    expect(r!.storeTax).toBe(0);
    expect(r!.importEstimate).toBe(0);
    expect(r!.total).toBe(138);
  });

  it("suppresses the import estimate for a tax-exempt buyer even when opted in", () => {
    const d = dist({ taxMode: "export-exempt" });
    const r = computeLandedCost(listing(), d, dest, {
      taxExempt: true,
      includeImportEstimate: true,
    });
    expect(r!.importEstimate).toBe(0);
    expect(r!.total).toBe(138);
  });

  it("treats a missing or non-finite taxRate as zero for an origin store", () => {
    const d = dist({ taxMode: "origin" });
    expect(computeLandedCost(listing(), d, dest, {})!.storeTax).toBe(0);
    expect(
      computeLandedCost(listing({ taxRate: Number.NaN }), d, dest, {})!
        .storeTax,
    ).toBe(0);
  });

  it("includes the import estimate only when opted in", () => {
    const d = dist({ taxMode: "export-exempt" });
    const off = computeLandedCost(listing(), d, dest, {});
    expect(off!.importEstimate).toBe(0);
    const on = computeLandedCost(listing(), d, dest, {
      includeImportEstimate: true,
    });
    // TH VAT 7% + default duty 5% on (100 + 38) = 9.66 + 6.9 = 16.56
    expect(on!.importEstimate).toBeCloseTo(16.56, 2);
    expect(on!.total).toBeCloseTo(154.56, 2);
  });

  it("does not double-count destination VAT in the import estimate", () => {
    const d = dist({ taxMode: "destination" });
    const r = computeLandedCost(listing(), d, dest, {
      includeImportEstimate: true,
    });
    // storeTax = TH VAT 7% on 100 = 7; importEstimate = duty 5% on (100+38) = 6.9
    expect(r!.storeTax).toBeCloseTo(7, 5);
    expect(r!.importEstimate).toBeCloseTo(6.9, 2);
    expect(r!.total).toBeCloseTo(151.9, 2);
  });

  it("returns null when shipping is unknown", () => {
    const d = dist({ shippingCosts: {} });
    expect(computeLandedCost(listing(), d, dest, {})).toBeNull();
  });

  it("converts a non-USD listing into the destination currency", () => {
    const d = dist({ currency: "EUR", taxMode: "none" });
    const r = computeLandedCost(
      listing({ price: 100, currency: "EUR" }),
      d,
      { countryCode: "TH", currency: "USD" },
      {},
    );
    expect(r).not.toBeNull();
    expect(r!.currency).toBe("USD");
    // EUR→USD: (100 / 0.92) * 1 = 108.69565…
    expect(r!.price).toBeCloseTo(108.6957, 3);
    // Shipping is the distributor's EUR 38 converted to USD, not the raw 38.
    expect(r!.shipping).toBeCloseTo(41.3043, 3);
    expect(r!.shipping).not.toBe(38);
    expect(r!.total).toBeCloseTo(150, 3);
  });
});

describe("rankByLandedCost", () => {
  it("sorts by total landed cost ascending", () => {
    const cheap = listing({ distributorId: "server2u-my", price: 100 });
    const dear = listing({ distributorId: "server2u-my", price: 300 });
    const ranked = rankByLandedCost([dear, cheap], dest, {});
    expect(ranked).toHaveLength(2);
    expect(ranked[0]!.price).toBeLessThan(ranked[1]!.price);
  });

  it("drops a listing whose distributor is unknown", () => {
    const known = listing({ distributorId: "server2u-my", price: 100 });
    const unknown = listing({ distributorId: "does-not-exist", price: 50 });
    const ranked = rankByLandedCost([unknown, known], dest, {});
    expect(ranked).toHaveLength(1);
    expect(ranked[0]!.distributorId).toBe("server2u-my");
  });

  it("drops listings whose shipping to the destination is unknown", () => {
    const a = listing({ distributorId: "server2u-my", price: 100 });
    const ranked = rankByLandedCost(
      [a],
      { countryCode: "ZZ", currency: "USD" },
      {},
    );
    expect(ranked).toHaveLength(0);
  });

  it("excludes out-of-stock listings", () => {
    const inStock = listing({ distributorId: "server2u-my", price: 100 });
    const out = listing({
      distributorId: "server2u-my",
      price: 50,
      stockStatus: "out_of_stock",
    });
    const ranked = rankByLandedCost([out, inStock], dest, {});
    expect(ranked).toHaveLength(1);
    expect(ranked[0]!.price).toBe(100);
  });

  it("excludes a zero-price in-stock listing", () => {
    const free = listing({ distributorId: "server2u-my", price: 0 });
    const paid = listing({ distributorId: "server2u-my", price: 100 });
    const ranked = rankByLandedCost([free, paid], dest, {});
    expect(ranked).toHaveLength(1);
    expect(ranked[0]!.price).toBe(100);
  });

  it("is deterministic across runs", () => {
    const a = listing({ distributorId: "server2u-my", price: 100 });
    const b = listing({ distributorId: "linitx-uk", price: 100 });
    const first = rankByLandedCost([a, b], dest, {}).map(
      (r) => r.distributorId,
    );
    const second = rankByLandedCost([b, a], dest, {}).map(
      (r) => r.distributorId,
    );
    expect(first).toEqual(second);
  });
});
