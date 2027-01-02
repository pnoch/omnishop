import {
  render,
  screen,
  fireEvent,
  renderHook,
  waitFor,
} from "@testing-library/react";
import { useSearchData } from "../src/hooks/use-search-data";
import { MemoryRouter, Routes, Route } from "react-router";
import { SearchModal } from "../src/components/SearchModal";
import { it, expect, vi } from "vitest";
import { Search } from "../src/pages/Search";
import { FREE_STATE, setEntitlementProvider } from "@/lib/entitlements";
import { FREE_WATCHLIST_LIMIT } from "@/lib/pro-features";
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
  watchlist: vi.fn(async (): Promise<{ id: string }[]> => []),
  add: vi.fn(async () => true),
  update: vi.fn(async (patch: object) => ({ ...patch })),
  cache: vi.fn(async () => []),
}));
vi.mock("../src/storage", () => ({
  storage: {
    addToWatchlist: api.add,
    updateSettings: api.update,
    getSettings: async () => ({ displayCurrency: "EUR", shipToCountry: "TH" }),
    getWatchlist: api.watchlist,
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
            store: {
              trackingKey: "retail-baseus-usb-c-cable-1234567890123",
              fetchedAt: Date.now(),
              available: true,
              usd: { min: 9.99, max: 18.99 },
            },
          },
          {
            title: "USB-C Cable Pro",
            url: "https://www.baseus.com/products/cable-pro",
            host: "www.baseus.com",
            store: { available: true },
          },
          {
            title: "USB-C Cable Plus",
            url: "https://www.baseus.com/products/cable-plus",
            host: "www.baseus.com",
            store: { available: false, usd: { min: 10, max: 10 } },
          },
        ],
      },
      storeOptions: {
        query: async ({ modelNumber }: { modelNumber: string }) =>
          modelNumber === "retail-baseus-usb-c-cable-1234567890123"
            ? {
                fetchedAt: Date.now(),
                variants: [
                  {
                    id: "555000111222333",
                    title: "Black",
                    sku: "CBL-B",
                    price: 9.99,
                    available: true,
                  },
                  {
                    id: "666000111222333",
                    title: "White",
                    sku: "CBL-W",
                    price: 12.99,
                    available: false,
                  },
                ],
              }
            : null,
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
  api.add.mockClear();
  render(
    <MemoryRouter initialEntries={["/search?q=USB-C%20cable"]}>
      <Routes>
        <Route path="/search" element={<Search />} />
        <Route path="/product/:id" element={<p>Saved detail</p>} />
      </Routes>
    </MemoryRouter>,
  );
  expect(
    await screen.findByRole("link", { name: /^USB-C Cable ↗/ }),
  ).toHaveAttribute("href", "https://www.baseus.com/products/cable");
  expect(screen.getByText(/9\.99.*18\.99 USD/)).toBeVisible();
  expect(screen.getByText(/Sold out/)).toBeVisible();
  expect(
    screen
      .queryAllByRole("button", { name: /Cable Plus/ })
      .filter((button) => !button.getAttribute("aria-label")?.startsWith("Compare ")),
  ).toHaveLength(0);
  expect(
    screen
      .queryAllByRole("button", { name: /Cable Pro/ })
      .filter((button) => !button.getAttribute("aria-label")?.startsWith("Compare ")),
  ).toHaveLength(0);
  fireEvent.click(
    screen.getByRole("button", { name: "Track starting price USB-C Cable" }),
  );
  const open = await screen.findByRole("button", {
    name: "Open saved USB-C Cable",
  });
  expect(api.add).toHaveBeenCalledWith(
    expect.objectContaining({
      listings: [
        expect.objectContaining({ price: 9.99, stockStatus: "unknown" }),
      ],
    }),
  );
  fireEvent.click(open);
  expect(screen.getByText("Saved detail")).toBeVisible();
  expect(api.add).toHaveBeenCalledTimes(1);
});
it("adds a destination-scoped seller shipping quote from a store card", async () => {
  api.update.mockClear();
  render(
    <MemoryRouter initialEntries={["/search?q=USB-C%20cable"]}>
      <Search />
    </MemoryRouter>,
  );
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Choose variant for USB-C Cable",
    }),
  );
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Select variant Black, $9.99 USD, in stock",
    }),
  );
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Add shipping quote for USB-C Cable to TH",
    }),
  );
  fireEvent.change(
    screen.getByLabelText("Seller shipping for www.baseus.com to TH"),
    { target: { value: "20" } },
  );
  fireEvent.click(
    screen.getByRole("button", {
      name: "Save shipping quote for USB-C Cable to TH",
    }),
  );
  const key = JSON.stringify([
    "TH",
    "EUR",
    "retail-baseus-usb-c-cable-1234567890123-v555000111222333",
  ]);
  await waitFor(() =>
    expect(api.update).toHaveBeenLastCalledWith({
      parcelEstimates: {
        [key]: {
          weight: "",
          quotes: {},
          sellerQuotes: { "retail-baseus:TH": "20" },
        },
      },
    }),
  );
  expect(await screen.findByText(/Est\..*to TH/)).toBeVisible();
  expect(
    screen.getByRole("button", {
      name: "Edit shipping quote for USB-C Cable to TH",
    }),
  ).toHaveTextContent("Shipping quote: 20 EUR");
});
it("merges a constraint-only follow-up into the previous desktop search", () => {
  render(
    <MemoryRouter initialEntries={["/search?q=wireless%20headphones"]}>
      <Routes>
        <Route path="/search" element={<Search />} />
      </Routes>
    </MemoryRouter>,
  );
  const input = screen.getByLabelText("Search products");
  expect(input).toHaveValue("wireless headphones");
  fireEvent.change(input, { target: { value: "under $150" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input).toHaveValue("wireless headphones under $150");
});
it("selects and tracks an exact retailer variant on desktop", async () => {
  api.add.mockClear();
  render(
    <MemoryRouter initialEntries={["/search?q=USB-C%20cable"]}>
      <Routes>
        <Route path="/search" element={<Search />} />
        <Route path="/product/:id" element={<p>Saved detail</p>} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Choose variant for USB-C Cable",
    }),
  );
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Select variant Black, $9.99 USD, in stock",
    }),
  );
  expect(
    screen.getByRole("link", { name: /^USB-C Cable ↗/ }),
  ).toHaveAttribute(
    "href",
    "https://www.baseus.com/products/cable?variant=555000111222333",
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Track price USB-C Cable" }),
  );
  await waitFor(() =>
    expect(api.add).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "retail-baseus-usb-c-cable-1234567890123-v555000111222333",
        name: "USB-C Cable – Black",
        retailVariant: {
          id: "555000111222333",
          title: "Black",
          sku: "CBL-B",
        },
        listings: [
          expect.objectContaining({
            price: 9.99,
            stockStatus: "in_stock",
            url: "https://www.baseus.com/products/cable?variant=555000111222333",
          }),
        ],
      }),
    ),
  );
});
it("checks current limits and opens a duplicate even if the free watchlist is full", async () => {
  api.add.mockClear();
  setEntitlementProvider({
    getState: async () => FREE_STATE,
    purchase: async () => FREE_STATE,
  });
  try {
    render(
      <MemoryRouter initialEntries={["/search?q=USB-C%20cable"]}>
        <Search />
      </MemoryRouter>,
    );
    const track = await screen.findByRole("button", {
      name: "Track starting price USB-C Cable",
    });
    const full = Array.from({ length: FREE_WATCHLIST_LIMIT }, (_, index) => ({
      id: String(index),
    }));
    api.watchlist.mockResolvedValueOnce(full);
    fireEvent.click(track);
    expect(
      await screen.findByText("Free watchlist limit reached."),
    ).toBeVisible();
    api.watchlist.mockResolvedValueOnce([
      ...full,
      { id: "retail-baseus-usb-c-cable-1234567890123" },
    ]);
    fireEvent.click(track);
    expect(
      await screen.findByRole("button", { name: "Open saved USB-C Cable" }),
    ).toBeVisible();
    expect(api.add).not.toHaveBeenCalled();
  } finally {
    setEntitlementProvider(null);
  }
});
it("allows retry after a failed store save and handles a duplicate at insert", async () => {
  api.add
    .mockClear()
    .mockRejectedValueOnce(new Error("storage"))
    .mockResolvedValueOnce(false);
  render(
    <MemoryRouter initialEntries={["/search?q=USB-C%20cable"]}>
      <Search />
    </MemoryRouter>,
  );
  const track = await screen.findByRole("button", {
    name: "Track starting price USB-C Cable",
  });
  fireEvent.click(track);
  expect(track).toBeDisabled();
  expect(await screen.findByText(/Couldn’t save to watchlist/)).toBeVisible();
  fireEvent.click(track);
  expect(
    await screen.findByRole("button", { name: "Open saved USB-C Cable" }),
  ).toBeVisible();
  expect(api.add).toHaveBeenCalledTimes(2);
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
  expect(
    screen.getByText(/RRR live search accepts exact OEM part numbers/),
  ).toBeTruthy();
  expect(screen.getAllByText("Open RRR by vehicle ↗").length).toBeGreaterThan(0);
});
it("filters grouped results and clears the shared filters", async () => {
  render(
    <MemoryRouter>
      <Search />
    </MemoryRouter>,
  );
  const input = screen.getByLabelText("Search products");
  fireEvent.change(input, { target: { value: "2017 Volvo XC90 ERAD" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await screen.findByText(/Matched: 2017 Volvo XC90 rear drive unit/, {}, { timeout: 2500 });
  const condition = await screen.findByLabelText("Condition");
  fireEvent.change(condition, { target: { value: "refurbished" } });
  expect(screen.getByText(/Drive unit/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("Maximum price (EUR)"), {
    target: { value: "10" },
  });
  expect(screen.queryByText(/Drive unit/)).toBeNull();
  expect(screen.getByText("No results match these filters")).toBeVisible();
  fireEvent.click(screen.getByText("Clear filters"));
  expect(await screen.findByText(/Drive unit/)).toBeVisible();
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
  await waitFor(() => {
    expect(screen.queryByText(/Manual estimate .* to SG/)).toBeNull();
    expect(screen.getByLabelText("Delivery charges for Motor one")).toHaveValue(
      "",
    );
  });
  fireEvent.change(screen.getByLabelText("Display currency"), {
    target: { value: "USD" },
  });
  expect(await screen.findAllByText(/≈ .* USD/)).toHaveLength(3);
  expect(api.update).toHaveBeenLastCalledWith({
    shipToCountry: "SG",
    displayCurrency: "USD",
  });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(screen.getByLabelText("Delivery charges for Motor one")).toHaveValue(
    "",
  );
  fireEvent.change(ship, { target: { value: "TH" } });
  await waitFor(() =>
    expect(screen.getByLabelText("Delivery charges for Motor one")).toHaveValue(
      "50",
    ),
  );
  expect(await screen.findByText(/Manual estimate .* to TH/)).toBeVisible();
});
