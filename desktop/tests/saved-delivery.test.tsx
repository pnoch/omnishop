import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { WatchlistRow } from "../src/components/watchlist/WatchlistRow";

it("shows a saved exact variant delivered estimate from its quote", () => {
  const id = "retail-keychron-wireless-keyboard-1-v555000111222333";
  const now = new Date().toISOString();
  render(
    <table>
      <tbody>
        <WatchlistRow
          product={{
            id,
            name: "Wireless Keyboard – Black",
            modelNumber: id,
            brand: "www.keychron.com",
            category: "wireless keyboard",
            description: "",
            addedAt: now,
            isWatched: true,
            retailVariant: { id: "555000111222333", title: "Black" },
            listings: [
              {
                distributorId: "retail-keychron",
                productId: id,
                price: 59.99,
                currency: "USD",
                stockStatus: "in_stock",
                url: "https://www.keychron.com/products/k",
                lastChecked: now,
                priceHistory: [],
              },
            ],
          }}
          displayCurrency="USD"
          settings={{
            shipToCountry: "TH",
            displayCurrency: "USD",
            parcelEstimates: {
              [JSON.stringify(["TH", "USD", id])]: {
                weight: "",
                quotes: {},
                sellerQuotes: { "retail-keychron:TH": "20" },
              },
            },
          }}
          selectionMode={false}
          selectedId={null}
          selectedIds={new Set()}
          insightMap={new Map()}
          dealScores={new Map()}
          tagDefinitions={{}}
          findingIds={new Set()}
          isAcquired={() => false}
          onOpen={() => {}}
          onToggleSelection={() => {}}
          onFindPrices={() => {}}
          onToggleAcquired={() => {}}
          onEditTags={() => {}}
          onRemove={() => {}}
        />
      </tbody>
    </table>,
  );
  expect(
    screen.getByText(/Exact variant · Est\. \$79\.99 delivered to TH/),
  ).toBeTruthy();
  expect(screen.queryByText(/Shipping unknown/)).toBeNull();
});
