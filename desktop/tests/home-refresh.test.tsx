import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router";
import { Home } from "../src/pages/Home";
import { Sidebar } from "../src/components/Sidebar";

const mockStorage = vi.hoisted(() => ({
  recordRecentProduct: vi.fn(async () => {}),
  getWatchlist: vi.fn(),
  getRecentProductIds: vi.fn().mockResolvedValue([]),
  getStockWatches: vi.fn().mockResolvedValue([]),
  addToWatchlist: vi.fn(),
  getAlerts: vi.fn(),
  getSettings: vi.fn(),
  getBackOrderReminders: vi.fn(),
}));

vi.mock("../src/storage", () => ({
  storage: mockStorage,
}));

vi.mock("../src/hooks/use-connection", () => ({
  useConnection: () => ({
    status: "signed-out",
    reachable: false,
    isRefreshing: false,
    lastCheckedAt: null,
    refetch: () => {},
  }),
}));

function renderHome() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Home />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockStorage.getWatchlist.mockResolvedValue([
    {
      id: "p1",
      name: "MikroTik hAP ac3",
      modelNumber: "hAP ac3",
      brand: "MikroTik",
      category: "Router",
      description: "",
      addedAt: new Date().toISOString(),
      isWatched: true,
      listings: [],
    },
  ]);
  mockStorage.getAlerts.mockResolvedValue([]);
  mockStorage.getSettings.mockResolvedValue({
    theme: "auto",
    displayCurrency: "USD",
    checkInterval: "manual",
    notificationsEnabled: true,
    stockAlerts: true,
    priceAlerts: true,
  });
  mockStorage.getBackOrderReminders.mockResolvedValue([]);
});

describe("shopping home", () => {
  it("offers unpriced discovery, explicit saves and focused search on a fresh profile", async () => {
    mockStorage.getWatchlist.mockResolvedValue([]);
    renderHome();
    expect(
      await screen.findByRole("link", {
        name: /search products or model numbers/i,
      }),
    ).toHaveAttribute("href", "/search?focus=1");
    expect(screen.getByRole("button", { name: "For you" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const feature = screen.getByRole("link", {
      name: /featured product.*compare offers/i,
    });
    expect(feature).toHaveAttribute("href", "/search?q=CRS804-4DDQ-hRM");
    expect(feature.querySelector("img")?.src).toMatch(/\.webp(?:\?|$)/);
    expect(feature).not.toHaveTextContent(/%|\$/);
    expect(screen.getByRole("link", { name: "Watchlist" })).toHaveAttribute(
      "href",
      "/watchlist",
    );
    expect(mockStorage.addToWatchlist).not.toHaveBeenCalled();
    mockStorage.addToWatchlist.mockResolvedValueOnce(true);
    await userEvent.click(
      screen.getAllByRole("button", { name: /^Save .* to watchlist/ })[0]!,
    );
    expect(mockStorage.addToWatchlist).toHaveBeenCalledWith(
      expect.objectContaining({ listings: [], isWatched: true }),
    );
    expect(screen.getByText(/saved .* to your watchlist/i)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Recent" }));
    expect(screen.getByText(/no recently viewed products/i)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Deals" }));
    expect(
      screen.getByRole("link", { name: /see all price drops/i }),
    ).toHaveAttribute("href", "/drops");
  });

  it("resolves local history in order, skips stale IDs and opens saved details", async () => {
    mockStorage.getRecentProductIds.mockResolvedValueOnce([
      "mikrotik-rb5009",
      "missing",
      "p1",
    ]);
    renderHome();
    await userEvent.click(
      await screen.findByRole("button", { name: "Recent" }),
    );
    const shelf = within(
      screen.getByRole("region", { name: "Recently viewed" }),
    );
    expect(
      shelf.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toEqual(["/product/mikrotik-rb5009", "/product/p1"]);
    await userEvent.click(screen.getByRole("button", { name: "Saved" }));
    expect(
      screen.getByRole("link", { name: /open saved MikroTik hAP ac3/i }),
    ).toHaveAttribute("href", "/product/p1");
    expect(mockStorage.addToWatchlist).not.toHaveBeenCalled();
  });

  it("features only the available drop even when the history is newest first", async () => {
    const [item] = await mockStorage.getWatchlist();
    const current = {
      price: 90,
      currency: "USD",
      stockStatus: "in_stock",
      date: new Date().toISOString(),
    };
    const previous = {
      ...current,
      price: 100,
      date: new Date(Date.now() - 86400000).toISOString(),
    };
    const listing = {
      ...current,
      distributorId: "shop",
      lastChecked: current.date,
      priceHistory: [current, previous],
    };
    mockStorage.getWatchlist.mockResolvedValue([
      {
        ...item,
        listings: [
          listing,
          {
            ...listing,
            distributorId: "sold-out",
            stockStatus: "out_of_stock",
            price: 10,
            priceHistory: [previous, { ...current, price: 10 }],
          },
        ],
      },
    ]);
    renderHome();
    const feature = await screen.findByRole("link", {
      name: /price drop.*compare offers/i,
    });
    expect(feature).toHaveAttribute("href", "/product/p1");
    expect(feature).toHaveTextContent(/10%.*90.*before shipping/i);
  });

  it("keeps the saved route and alert badge in the sidebar", async () => {
    mockStorage.getStockWatches.mockResolvedValueOnce([{}]);
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Saved" })).toHaveAttribute(
      "href",
      "/watchlist",
    );
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Alerts" })).toHaveTextContent(
        "1",
      ),
    );
  });
});

describe("home manual refresh", () => {
  it("refreshes the dashboard on demand", async () => {
    renderHome();
    const refreshButton = await screen.findByRole("button", {
      name: /refresh dashboard/i,
    });
    await waitFor(() =>
      expect(mockStorage.getBackOrderReminders).toHaveBeenCalled(),
    );
    const callsBefore = mockStorage.getBackOrderReminders.mock.calls.length;
    mockStorage.getBackOrderReminders.mockClear();
    mockStorage.getWatchlist.mockClear();
    await userEvent.click(refreshButton);
    await waitFor(() =>
      expect(mockStorage.getBackOrderReminders).toHaveBeenCalled(),
    );
    expect(mockStorage.getWatchlist).toHaveBeenCalled();
    expect(callsBefore).toBeGreaterThanOrEqual(1);
  });

  it("shows connection status in the header", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/settings" element={<div>Settings page</div>} />
        </Routes>
      </MemoryRouter>,
    );
    const badge = await screen.findByRole("button", {
      name: /connection status: signed out/i,
    });
    expect(badge).toHaveTextContent(/signed out/i);
    await userEvent.click(badge);
    expect(await screen.findByText("Settings page")).toBeInTheDocument();
  });
});
