import type { Product } from "./types";
import { getDistributorById } from "@shared/distributors";
import type { Destination, LandedCostOptions } from "./landed-cost";
import { pricedRoutes } from "./delivery-routes";
import { formatEstimate } from "./estimate-format";

export interface BuildOrderItem {
  productId: string;
  productName: string;
  distributorId: string;
  itemCost: number;
}

export interface BuildOrderStore {
  via?: string;
  distributorId: string;
  distributorName: string;
  items: BuildOrderItem[];
  itemsTotal: number;
  shipping: number;
  total: number;
}

export interface BuildOrderPlan {
  stores: BuildOrderStore[];
  itemsTotal: number;
  shippingTotal: number;
  total: number;
  currency: string;
  unassigned: string[];
}

export interface BuildOrderComparison {
  split: BuildOrderPlan;
  singleStore: BuildOrderPlan | null;
  savings: number;
}

interface Candidate {
  price: number;
  flatFee: number;
  shippingTaxRate: number;
  onwardRate: number;
  via?: string;
  parcelFee: number;
  productId: string;
  productName: string;
  distributorId: string;
  distributorName: string;
  itemCost: number;
  shipping: number;
  total: number;
}

function candidatesFor(
  product: Product,
  destination: Destination,
  options: LandedCostOptions,
): Candidate[] {
  const out: Candidate[] = [];
  // Thread the product's category into the landed-cost options so the import
  // estimate uses the right duty rate (most networking gear is duty-free),
  // matching Product Detail's per-product landed cost.
  const productOptions: LandedCostOptions = {
    ...options,
    category: product.category,
  };
  for (const listing of product.listings ?? []) {
    if (
      listing.stockStatus !== "in_stock" &&
      listing.stockStatus !== "back_order"
    )
      continue;
    if (!(listing.price > 0)) continue;
    const distributor = getDistributorById(listing.distributorId);
    if (!distributor) continue;
    for (const cost of pricedRoutes(
      listing,
      destination,
      productOptions,
      product.id,
    ))
      out.push({
        price: cost.price,
        productId: product.id,
        productName: product.name,
        distributorId: listing.distributorId,
        distributorName: cost.via
          ? `${distributor.name} via ${cost.via}`
          : distributor.name,
        via: cost.via,
        parcelFee: cost.parcelFee ?? 0,
        flatFee: cost.flatFee ?? 0,
        shippingTaxRate: cost.shippingTaxRate ?? 0,
        onwardRate: cost.onwardRate ?? 0,
        itemCost: cost.total - cost.shipping,
        shipping: cost.shipping,
        total: cost.total,
      });
  }
  return out;
}

function planFromStores(
  stores: BuildOrderStore[],
  currency: string,
  unassigned: string[],
): BuildOrderPlan {
  const itemsTotal = stores.reduce((s, st) => s + st.itemsTotal, 0);
  const shippingTotal = stores.reduce((s, st) => s + st.shipping, 0);
  return {
    stores,
    itemsTotal,
    shippingTotal,
    total: itemsTotal + shippingTotal,
    currency,
    unassigned,
  };
}

function routeKey(c: Candidate) {
  return JSON.stringify([c.distributorId, c.via]);
}

function groupShipments(chosen: Candidate[]) {
  // Allocate shared freight by item value so mixed duty rates apply to each item's share.
  const freight = new Map<
    string,
    { seller: number; flat: number; value: number }
  >();
  for (const c of chosen) {
    const key = routeKey(c);
    const shared = freight.get(key) ?? { seller: 0, flat: 0, value: 0 };
    shared.seller = Math.max(
      shared.seller,
      c.shipping - c.parcelFee - c.flatFee,
    );
    shared.flat = Math.max(shared.flat, c.flatFee);
    shared.value += c.price;
    freight.set(key, shared);
  }
  const groups = new Map<string, BuildOrderStore>();
  for (const c of chosen) {
    const key = routeKey(c);
    const shared = freight.get(key)!;
    const share = c.price / shared.value;
    const sellerDelta =
      shared.seller * share - (c.shipping - c.parcelFee - c.flatFee);
    const flatDelta = shared.flat * share - c.flatFee;
    const itemCost =
      c.itemCost +
      sellerDelta * c.shippingTaxRate +
      (sellerDelta + flatDelta) * c.onwardRate;
    const store: BuildOrderStore = groups.get(key) ?? {
      distributorId: c.distributorId,
      distributorName: c.distributorName,
      via: c.via,
      items: [],
      itemsTotal: 0,
      shipping: 0,
      total: 0,
    };
    store.items.push({
      productId: c.productId,
      productName: c.productName,
      distributorId: c.distributorId,
      itemCost,
    });
    store.itemsTotal += itemCost;
    store.shipping += c.parcelFee;
    groups.set(key, store);
  }
  for (const [key, store] of groups) {
    const shared = freight.get(key)!;
    store.shipping += shared.seller + shared.flat;
    store.total = store.itemsTotal + store.shipping;
  }
  return [...groups.values()];
}

export function computeBuildOrder(
  watchlist: Product[],
  destination: Destination,
  options: LandedCostOptions,
): BuildOrderComparison {
  const perProduct = watchlist.map((p) => ({
    product: p,
    candidates: candidatesFor(p, destination, options),
  }));
  const unassigned = perProduct
    .filter((e) => e.candidates.length === 0)
    .map((e) => e.product.id);

  const chosen = perProduct.flatMap(({ candidates }) =>
    candidates.length
      ? [candidates.reduce((a, b) => (b.total < a.total ? b : a))]
      : [],
  );
  const splitStores = groupShipments(chosen);
  const split = planFromStores(splitStores, destination.currency, unassigned);

  const routeKeys = new Set(perProduct[0]?.candidates.map(routeKey));
  let singleStore: BuildOrderPlan | null = null;
  for (const key of routeKeys) {
    const items: Candidate[] = [];
    for (const { candidates } of perProduct) {
      const here = candidates.filter((c) => routeKey(c) === key);
      if (here.length === 0) break;
      const best = here.reduce((a, b) => (b.total < a.total ? b : a));
      items.push(best);
    }
    if (items.length !== perProduct.length) continue;
    const plan = planFromStores(
      groupShipments(items),
      destination.currency,
      [],
    );
    if (!singleStore || plan.total < singleStore.total) singleStore = plan;
  }

  return {
    split,
    singleStore,
    savings: split.total - (singleStore?.total ?? split.total),
  };
}

/**
 * One-line recommendation shared by mobile and desktop, so the same comparison
 * cannot be phrased differently on the two surfaces.
 */
export function describeBuildOrder(comparison: BuildOrderComparison): string {
  const { singleStore, savings } = comparison;
  if (!singleStore) {
    // No store carries everything, so the split is the only option — not a tie.
    return "No single store has everything — the split order is the way to go";
  }
  if (savings > 0) {
    return `Order everything from ${singleStore.stores[0]!.distributorName} and save ${formatEstimate(savings, singleStore.currency)}`;
  }
  if (savings < 0) {
    return `Splitting saves ${formatEstimate(-savings, singleStore.currency)}`;
  }
  return "Similar cost either way";
}
