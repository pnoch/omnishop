import type { Product } from "./types";
import { convertPrice, hasExchangeRate } from "./currency";
import { computeBasketValue } from "./watchlist-stats";

export interface WatchlistSummary {
  // Sum of every listing's converted price (all distributors, all stock
  // statuses). Secondary: the card leads with basketValue, which is what a
  // buyer would actually pay.
  totalValue: number;
  // Cheapest orderable price per product, matching the Stats basket.
  basketValue: number;
  basketCount: number;
  basketExcluded: number;
  listingCount: number;
  inStock: number;
  backOrder: number;
  outOfStock: number;
}

export function computeWatchlistSummary(
  watchlist: Product[],
  displayCurrency: string,
): WatchlistSummary {
  let totalValue = 0;
  let listingCount = 0;
  let inStock = 0;
  let backOrder = 0;
  let outOfStock = 0;

  for (const product of watchlist) {
    for (const listing of product.listings ?? []) {
      listingCount++;
      if (
        listing.price > 0 &&
        listing.currency &&
        hasExchangeRate(listing.currency) &&
        hasExchangeRate(displayCurrency)
      ) {
        const c = convertPrice(
          listing.price,
          listing.currency,
          displayCurrency,
        );
        if (c !== null) totalValue += c;
      }
      if (listing.stockStatus === "in_stock") inStock++;
      else if (listing.stockStatus === "back_order") backOrder++;
      else if (listing.stockStatus === "out_of_stock") outOfStock++;
    }
  }

  const basket = computeBasketValue(watchlist, displayCurrency);
  return {
    totalValue,
    basketValue: basket.total,
    basketCount: basket.productCount,
    basketExcluded: basket.excludedCount,
    listingCount,
    inStock,
    backOrder,
    outOfStock,
  };
}
