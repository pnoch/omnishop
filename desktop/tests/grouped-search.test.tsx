import { render, screen, fireEvent, renderHook } from "@testing-library/react";
import { useSearchData } from "../src/hooks/use-search-data";
import { MemoryRouter, Routes, Route } from "react-router";
import { SearchModal } from "../src/components/SearchModal";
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
const api = vi.hoisted(() => ({
  add: vi.fn(async () => true),
  update: vi.fn(async (patch: object) => ({ ...patch })),
  cache: vi.fn(async () => []),
}));
vi.mock("../src/storage", () => ({
  storage: {
    addToWatchlist: api.add,
    updateSettings: api.update,
    getSettings: async () => ({ displayCurrency: "EUR", shipToCountry: "TH" }),
    getWatchlist: async () => [],
    getDiscoveredProducts: async () => [],
  },
}));
vi.mock("../src/lib/trpc", () => ({
  createTRPCClient: () => ({
    products: {
      searchStores: {
        query: async () => [
          {
            title: "USB-C Cable",
            url: "https://www.baseus.com/products/cable",
            host: "www.baseus.com",
            store: { available: false, usd: { min: 9.99, max: 18.99 } },
          },
        ],
      },
      searchWeb: {
        mutate: async () => ({
          kind: "results",
          links: [
            {
              title: "Another switch",
              host: "example.com",
              url: "https://example.com/switch",
            },
          ],
        }),
      },
      cachedOffers: { query: api.cache },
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
it("focuses a linked single model, checks prices on demand and opens a saved heart", async () => {
  render(
    <MemoryRouter initialEntries={["/search?q=CRS804-4DDQ-hRM&focus=1"]}>
      <Routes>
        <Route path="/search" element={<Search />} />
        <Route path="/product/:id" element={<p>Saved detail</p>} />
      </Routes>
    </MemoryRouter>,
  );
  const input = screen.getByLabelText("Search products");
  expect(input).toHaveValue("CRS804-4DDQ-hRM");
  expect(await screen.findByRole("heading", { name: "1 model" })).toBeVisible();
  expect(input).toHaveFocus();
  expect(
    screen.getByAltText("MikroTik CRS804-4DDQ-hRM").closest("article"),
  ).toHaveClass("col-span-full");
  expect(api.cache).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "Compare offers for CRS804-4DDQ-hRM" }),
  );
  expect(await screen.findByText(/No recent in-stock prices/)).toBeVisible();
  fireEvent.click(
    screen.getByRole("button", { name: /Add MikroTik CRS804.* to watchlist/ }),
  );
  expect(api.add).toHaveBeenCalledWith(
    expect.objectContaining({ id: "mikrotik-crs804-4ddq-hrm" }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: /Open saved MikroTik CRS804/ }),
  );
  expect(screen.getByText("Saved detail")).toBeVisible();
});
it("shows a direct seller link, full variant range and sold-out label", async () => {
  render(
    <MemoryRouter initialEntries={["/search?q=USB-C%20cable"]}>
      <Search />
    </MemoryRouter>,
  );
  expect(
    await screen.findByRole("link", { name: /USB-C Cable/ }),
  ).toHaveAttribute("href", "https://www.baseus.com/products/cable");
  expect(screen.getByText(/9\.99.*18\.99 USD/)).toBeVisible();
  expect(screen.getByText(/Sold out/)).toBeVisible();
});
it("continues quick search into a responsive catalog grid with full-width expansion", async () => {
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<SearchModal open onClose={() => {}} />} />
        <Route path="/search" element={<Search />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText(/Search products by name/), {
    target: { value: "Switch" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Open full search" }));
  expect(screen.getByLabelText("Search products")).toHaveValue("Switch");
  const cards = screen.getAllByRole("article");
  expect(cards.length).toBeGreaterThan(1);
  expect(cards[0].parentElement).toHaveClass("grid");
  expect(cards[0]).not.toHaveClass("col-span-full");
  fireEvent.click(
    screen.getByRole("button", { name: "Search the web with Brave" }),
  );
  expect(
    (await screen.findByText(/Another switch/)).closest("article"),
  ).toHaveClass("col-span-full");
  fireEvent.click(
    screen.getAllByRole("button", { name: /Compare offers for/ })[0],
  );
  expect(cards[0]).toHaveClass("col-span-full");
  expect(await screen.findByText(/No recent in-stock prices/)).toBeVisible();
});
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
  expect(button.closest("article")).toHaveClass("col-span-full");
  const ship = screen.getByLabelText("Ship to country");
  expect(ship).toHaveValue("TH");
  fireEvent.change(ship, { target: { value: "SG" } });
  expect(await screen.findByText(/Manual estimate .* to SG/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("Display currency"), {
    target: { value: "USD" },
  });
  expect(await screen.findAllByText(/≈ .* USD/)).toHaveLength(2);
  expect(api.update).toHaveBeenLastCalledWith({
    shipToCountry: "SG",
    displayCurrency: "USD",
  });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(screen.getByLabelText("Delivery charges for Motor one")).toHaveValue(
    "50",
  );
});
