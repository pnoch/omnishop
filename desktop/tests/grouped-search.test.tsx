import { render, screen, fireEvent, renderHook } from "@testing-library/react";
import { useSearchData } from "../src/hooks/use-search-data";
import { MemoryRouter } from "react-router";
import { it, expect, vi } from "vitest";
import { Search } from "../src/pages/Search";
it("never exposes the previous model under an edited query", () => {
  const seen: string[] = [];
  const h = renderHook(
    (query: string) => {
      const data = useSearchData({
        query,
        searchTagIds: [],
        searchTagMode: "any",
        selectedCategory: null,
        selectedBrand: null,
        catalogSort: "relevance",
      });
      if (query === "cheap 24-port 10G switch")
        seen.push(...data.sortedResults.map((p) => p.modelNumber));
      return data;
    },
    { initialProps: "CRS804-4DDQ-hRM" },
  );
  expect(h.result.current.sortedResults.length).toBeGreaterThan(0);
  h.rerender("cheap 24-port 10G switch");
  expect(seen).not.toContain("CRS804-4DDQ-hRM");
});
vi.mock("../src/storage", () => ({
  storage: {
    getSettings: async () => ({ displayCurrency: "EUR", shipToCountry: "TH" }),
    getWatchlist: async () => [],
    getDiscoveredProducts: async () => [],
  },
}));
vi.mock("../src/lib/trpc", () => ({
  createTRPCClient: () => ({
    products: {
      searchRrr: {
        query: async () => ({
          kind: "results",
          listings: ["one", "two"].map((itemId) => ({
            source: "rrr",
            itemId,
            title: "Motor " + itemId,
            condition: "Used",
            manufacturerNumber: "36011726",
            availability: "instant",
            price: 600,
            currency: "EUR",
            url: `https://rrr.lt/en/used-part/${itemId}`,
          })),
        }),
      },
      searchEbay: {
        query: async ({ query }: { query: string }) =>
          query.endsWith("rear drive unit")
            ? {
                kind: "results",
                source: "api",
                listings: [
                  {
                    itemId: "222",
                    title: "Drive unit",
                    price: 400,
                    currency: "USD",
                    condition: "Seller refurbished",
                    url: "https://www.ebay.com/itm/222",
                  },
                ],
              }
            : { kind: "empty" },
      },
    },
  }),
}));
it("shows which query found a refurbished listing", async () => {
  render(
    <MemoryRouter>
      <Search />
    </MemoryRouter>,
  );
  const input = screen.getByLabelText("Search products");
  fireEvent.change(input, { target: { value: "2017 Volvo XC90 ERAD" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(
    await screen.findByText(
      /Matched: 2017 Volvo XC90 rear drive unit/,
      {},
      { timeout: 2500 },
    ),
  ).toBeTruthy();
  expect(screen.getByText(/Seller refurbished/)).toBeTruthy();
});
it("groups OEM offers, retaining individual review actions and delivery charges", async () => {
  render(
    <MemoryRouter>
      <Search />
    </MemoryRouter>,
  );
  const input = screen.getByLabelText("Search products");
  fireEvent.change(input, { target: { value: "36011726" } });
  fireEvent.keyDown(input, { key: "Enter" });
  const button = await screen.findByRole("button", {
    name: "Compare offers for 36011726",
  });
  expect(
    screen.getAllByText("36011726", { selector: "article strong" }),
  ).toHaveLength(1);
  fireEvent.click(button);
  expect(screen.getAllByText("Review RRR listing")).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Delivery charges for Motor one"), {
    target: { value: "50" },
  });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(screen.getByLabelText("Delivery charges for Motor one")).toHaveValue(
    "50",
  );
});
