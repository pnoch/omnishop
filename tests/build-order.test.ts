import { describe, expect, it } from "vitest";
import {
  computeBuildOrder,
  describeBuildOrder,
  type BuildOrderPlan,
} from "../lib/build-order";
import type { Product } from "../lib/types";
import { computeSourcing } from "../lib/reseller";
import { rankByLandedCost } from "../lib/landed-cost";
import { parcelKey } from "../lib/delivery-routes";

// Two real USD distributors that ship to TH (Asia-Pacific): balticnetworks-us
// (shipping 55) and linktechs-us (shipping 57). baltic carries both products;
// linktechs carries only p1 (cheaper there).
function listing(distributorId: string, price: number) {
  return {
    distributorId,
    productId: "x",
    price,
    currency: "USD",
    stockStatus: "in_stock",
    url: "",
    lastChecked: "2026-01-01T00:00:00.000Z",
    priceHistory: [],
  };
}
const watchlist = [
  {
    id: "p1",
    name: "P1",
    listings: [listing("balticnetworks-us", 120), listing("linktechs-us", 100)],
  },
  { id: "p2", name: "P2", listings: [listing("balticnetworks-us", 200)] },
] as unknown as Product[];

const dest = { countryCode: "TH", currency: "USD" };
const opts = {};

describe("computeBuildOrder", () => {
  it("bills the heavier of actual and dimensional weight and skips partial dimensions", () => {
    const get = (length: string, weight: string, quote = "") =>
      computeSourcing(
        watchlist,
        {
          ...dest,
          forwarders: [{ country: "US", currency: "USD", perKg: 2 }],
          parcelEstimates: {
            [parcelKey(dest, "p1")]: {
              weight,
              quotes: { US: quote },
              dimensions: {
                length,
                width: "30",
                height: "20",
                divisor: "6000",
              },
            },
          },
        },
        {},
      ).lines[0].buyUnit;
    expect(get("40", "2")).toBe(128);
    expect(get("40", "5")).toBe(130);
    expect(get("", "2")).toBe(157);
    expect(get("40", "2", "3")).toBe(123);
  });
  it("charges Thai imports on the shared shipping charge once", () => {
    const plan = computeBuildOrder(watchlist, dest, {
      includeImportEstimate: true,
    });
    expect(plan.singleStore?.total).toBeCloseTo((320 + 55) * 1.12);
    const forwarded = computeBuildOrder(
      watchlist,
      { ...dest, forwarders: [{ country: "US", currency: "USD", flat: 5 }] },
      { includeImportEstimate: true },
    );
    expect(forwarded.singleStore?.total).toBeCloseTo((320 + 18 + 5) * 1.12);
  });
  it("uses the seller quote only for the matching product, seller and warehouse", () => {
    const home = {
      ...dest,
      forwarders: [{ country: "US", currency: "USD", flat: 5 }],
      parcelEstimates: {
        [parcelKey(dest, "p1")]: {
          weight: "",
          quotes: {},
          sellerQuotes: { "linktechs-us:US": "0" },
        },
      },
    };
    expect(computeSourcing(watchlist, home, {}).lines[0].buyUnit).toBe(105);
    expect(computeBuildOrder(watchlist, home, {}).split.total).toBe(105 + 223);
    expect(
      computeSourcing(watchlist, { ...home, deliveryFilter: "direct" }, {})
        .lines[0].buyUnit,
    ).toBe(157);
  });
  it("cannot override Apple's US shipping restriction with a direct quote", () => {
    const home = {
      ...dest,
      parcelEstimates: {
        [parcelKey(dest, "x")]: {
          weight: "",
          quotes: {},
          sellerQuotes: { "apple-us:TH": "0" },
        },
      },
    };
    const offers = watchlist[0].listings.map((l) => ({
      ...l,
      distributorId: "apple-us",
    }));
    expect(rankByLandedCost(offers, home, {})).toEqual([]);
    expect(
      rankByLandedCost(
        offers,
        { ...home, forwarders: [{ country: "US", flat: 10, currency: "USD" }] },
        {},
      )[0],
    ).toMatchObject({ via: "US", total: 110 });
  });
  it("shares the base charge but adds both billed weights for a warehouse shipment", () => {
    const destination = {
      ...dest,
      forwarders: [{ country: "US", currency: "USD", flat: 5, perKg: 2 }],
      parcelEstimates: {
        [parcelKey(dest, "p1")]: { weight: "1", quotes: {} },
        [parcelKey(dest, "p2")]: { weight: "3", quotes: {} },
      },
    };
    expect(
      computeBuildOrder(watchlist, destination, {}).singleStore?.total,
    ).toBe(320 + 18 + 5 + 8);
    expect(computeSourcing(watchlist, destination, {}).lines[0].buyUnit).toBe(
      127,
    );
  });
  it("uses a US warehouse in all comparisons and charges the flat fee once per store", () => {
    const destination = {
      ...dest,
      forwarders: [{ country: "US", currency: "USD", flat: 5 }],
    };
    const best = rankByLandedCost(watchlist[0].listings, destination, {})[0];
    expect(best).toMatchObject({ via: "US", total: 125 });
    const sheet = computeSourcing(watchlist, destination, {});
    expect(sheet.lines[0]).toMatchObject({
      buyUnit: 125,
      via: "US",
      spreadMax: 143,
    });
    const order = computeBuildOrder(watchlist, destination, {});
    expect(order.split.total).toBe(125 + 223);
    expect(order.singleStore?.total).toBe(343);
    expect(order.singleStore?.stores[0].distributorName).toContain("via US");
  });
  it("builds the split plan with shipping once per store", () => {
    const { split } = computeBuildOrder(watchlist, dest, opts);
    expect(split.stores.map((s) => s.distributorId).sort()).toEqual([
      "balticnetworks-us",
      "linktechs-us",
    ]);
    const baltic = split.stores.find(
      (s) => s.distributorId === "balticnetworks-us",
    )!;
    const link = split.stores.find((s) => s.distributorId === "linktechs-us")!;
    expect(baltic.itemsTotal).toBe(200);
    expect(link.itemsTotal).toBe(100);
    expect(split.shippingTotal).toBe(baltic.shipping + link.shipping);
    expect(split.total).toBe(split.itemsTotal + split.shippingTotal);
  });

  it("builds the single-store plan from the store carrying everything", () => {
    const { singleStore } = computeBuildOrder(watchlist, dest, opts);
    expect(singleStore).not.toBeNull();
    expect(singleStore!.stores).toHaveLength(1);
    expect(singleStore!.stores[0]!.distributorId).toBe("balticnetworks-us");
    expect(singleStore!.itemsTotal).toBe(320);
  });

  it("reports savings as split.total - singleStore.total", () => {
    const { split, singleStore, savings } = computeBuildOrder(
      watchlist,
      dest,
      opts,
    );
    expect(savings).toBe(split.total - singleStore!.total);
  });

  it("lists unassigned products with no orderable listing", () => {
    const wl = [
      { id: "p1", name: "P1", listings: [listing("balticnetworks-us", 100)] },
      { id: "p2", name: "P2", listings: [] },
    ] as unknown as Product[];
    const { split } = computeBuildOrder(wl, dest, opts);
    expect(split.unassigned).toEqual(["p2"]);
  });

  it("returns a null single-store plan when no store carries everything", () => {
    const wl = [
      { id: "p1", name: "P1", listings: [listing("balticnetworks-us", 100)] },
      { id: "p2", name: "P2", listings: [listing("linktechs-us", 100)] },
    ] as unknown as Product[];
    expect(computeBuildOrder(wl, dest, opts).singleStore).toBeNull();
  });

  it("charges a store's shipping once even when it holds several products", () => {
    const wl = [
      {
        id: "p1",
        name: "P1",
        listings: [
          listing("balticnetworks-us", 100),
          listing("linktechs-us", 300),
        ],
      },
      { id: "p2", name: "P2", listings: [listing("balticnetworks-us", 200)] },
    ] as unknown as Product[];
    const { split } = computeBuildOrder(wl, dest, opts);
    const baltic = split.stores.find(
      (s) => s.distributorId === "balticnetworks-us",
    )!;
    expect(baltic.items).toHaveLength(2);
    expect(baltic.itemsTotal).toBe(300);
    expect(baltic.shipping).toBe(55);
    expect(split.shippingTotal).toBe(55);
    expect(split.total).toBe(355);
  });

  it("picks the cheaper distributor when both carry every product", () => {
    const wl = [
      {
        id: "p1",
        name: "P1",
        listings: [
          listing("balticnetworks-us", 100),
          listing("linktechs-us", 120),
        ],
      },
      {
        id: "p2",
        name: "P2",
        listings: [
          listing("balticnetworks-us", 200),
          listing("linktechs-us", 210),
        ],
      },
    ] as unknown as Product[];
    const { singleStore } = computeBuildOrder(wl, dest, opts);
    expect(singleStore).not.toBeNull();
    expect(singleStore!.stores[0]!.distributorId).toBe("balticnetworks-us");
    expect(singleStore!.total).toBe(355);
  });

  it("assigns a product to unassigned when its only listing has unknown shipping", () => {
    const wl = [
      { id: "p1", name: "P1", listings: [listing("balticnetworks-us", 100)] },
    ] as unknown as Product[];
    const { split } = computeBuildOrder(
      wl,
      { countryCode: "ZZ", currency: "USD" },
      opts,
    );
    expect(split.unassigned).toEqual(["p1"]);
  });

  it("reports zero savings when there is no single-store plan", () => {
    const wl = [
      { id: "p1", name: "P1", listings: [listing("balticnetworks-us", 100)] },
      { id: "p2", name: "P2", listings: [listing("linktechs-us", 100)] },
    ] as unknown as Product[];
    const { singleStore, savings } = computeBuildOrder(wl, dest, opts);
    expect(singleStore).toBeNull();
    expect(savings).toBe(0);
  });

  it("ranks by landed total, not item cost", () => {
    // Baltic costs 200 + 55, Link costs 199 + 57.
    const wl = [
      {
        id: "p1",
        name: "P1",
        listings: [
          listing("balticnetworks-us", 200),
          listing("linktechs-us", 199),
        ],
      },
    ] as unknown as Product[];
    const { split } = computeBuildOrder(wl, dest, opts);
    expect(split.stores).toHaveLength(1);
    expect(split.stores[0]!.distributorId).toBe("balticnetworks-us");
    expect(split.stores[0]!.itemsTotal).toBe(200);
  });

  it("skips a zero-price listing so it cannot anchor the plan", () => {
    const wl = [
      {
        id: "p1",
        name: "P1",
        listings: [
          listing("balticnetworks-us", 0),
          listing("linktechs-us", 100),
        ],
      },
    ] as unknown as Product[];
    const { split } = computeBuildOrder(wl, dest, opts);
    expect(split.stores).toHaveLength(1);
    expect(split.stores[0]!.distributorId).toBe("linktechs-us");
  });
});

function plan(total: number): BuildOrderPlan {
  return {
    stores: [{ distributorName: "Baltic Networks" }],
    itemsTotal: total,
    shippingTotal: 0,
    total,
    currency: "USD",
    unassigned: [],
  } as unknown as BuildOrderPlan;
}

describe("describeBuildOrder", () => {
  it("recommends the split when no store carries everything", () => {
    const comparison = { split: plan(100), singleStore: null, savings: 0 };
    expect(describeBuildOrder(comparison)).toContain(
      "No single store has everything",
    );
  });

  it("quantifies the saving from ordering at one store", () => {
    const comparison = computeBuildOrder(watchlist, dest, opts);
    expect(comparison.savings).toBeGreaterThan(0);
    expect(describeBuildOrder(comparison)).toContain(
      "Order everything from Baltic Networks and save",
    );
  });

  it("says how much splitting saves when one store is dearer", () => {
    expect(
      describeBuildOrder({
        split: plan(100),
        singleStore: plan(130),
        savings: -30,
      }),
    ).toBe("Splitting saves ~$30 est.");
  });

  it("calls a tie similar", () => {
    expect(
      describeBuildOrder({
        split: plan(100),
        singleStore: plan(100),
        savings: 0,
      }),
    ).toBe("Similar cost either way");
  });
});
