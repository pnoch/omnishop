import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Product } from "../../lib/types";

const mockStorage = vi.hoisted(() => ({
  recordRecentProduct: vi.fn(async () => {}),
  updateManualMarketplacePrice: vi.fn(),
}));

vi.mock("../src/storage", () => ({ storage: mockStorage }));

import { MarketplacePanel } from "../src/components/product/MarketplacePanel";

const product = {
  id: "p1",
  name: "Rack shelf",
  listings: [
    {
      distributorId: "ebay",
      productId: "p1",
      price: 349.99,
      currency: "USD",
      stockStatus: "in_stock",
      url: "",
      lastChecked: "2026-01-01T00:00:00.000Z",
      priceHistory: [],
    },
  ],
  marketplace: {
    platform: "ebay",
    variant: "Black, 1U",
    seller: "rackco",
    monitoringStatus: "manual",
    canonicalUrl: "https://www.ebay.com/itm/123",
  },
} as unknown as Product;

beforeEach(() => {
  vi.clearAllMocks();
  mockStorage.updateManualMarketplacePrice.mockResolvedValue(undefined);
});

describe("MarketplacePanel", () => {
  it("shows the synced listing and the desktop limitation", () => {
    render(<MarketplacePanel product={product} onUpdated={() => {}} />);

    expect(screen.getByText("eBay")).toBeInTheDocument();
    expect(screen.getByText(/Black, 1U/)).toBeInTheDocument();
    expect(screen.getByText(/rackco/)).toBeInTheDocument();
    expect(screen.getByText(/349/)).toBeInTheDocument();
    expect(
      screen.getByText(/managed in the mobile app/i),
    ).toBeInTheDocument();
  });

  it("keeps save disabled until the price parses", () => {
    render(<MarketplacePanel product={product} onUpdated={() => {}} />);
    const input = screen.getByLabelText(/Updated manual USD price/i);
    const save = screen.getByRole("button", { name: /save manual price/i });

    expect(save).toBeDisabled();
    fireEvent.change(input, { target: { value: "abc" } });
    expect(save).toBeDisabled();
    fireEvent.change(input, { target: { value: "399.5" } });
    expect(save).not.toBeDisabled();
  });

  it("saves the manual price, refreshes the product and confirms", async () => {
    const onUpdated = vi.fn();
    const onSaved = vi.fn();
    render(
      <MarketplacePanel
        product={product}
        onUpdated={onUpdated}
        onSaved={onSaved}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Updated manual USD price/i), {
      target: { value: "399.5" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save manual price/i }));

    await waitFor(() =>
      expect(mockStorage.updateManualMarketplacePrice).toHaveBeenCalledWith(
        "p1",
        "399.5",
      ),
    );
    expect(onUpdated).toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalled();
  });

  it("reports a save failure instead of a false success", async () => {
    mockStorage.updateManualMarketplacePrice.mockRejectedValue(
      new Error("disk full"),
    );
    render(<MarketplacePanel product={product} onUpdated={() => {}} />);

    fireEvent.change(screen.getByLabelText(/Updated manual USD price/i), {
      target: { value: "399.5" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save manual price/i }));

    expect(await screen.findByText(/disk full/)).toBeInTheDocument();
  });
});
