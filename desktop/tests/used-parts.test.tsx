import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { UsedParts } from "../src/components/search/UsedParts";
const { add, query, rrrQuery } = vi.hoisted(() => ({
  add: vi.fn(async () => true),
  query: vi.fn(async () => ({
    kind: "results",
    source: "api",
    listings: [
      {
        title: "Camry lamp",
        itemId: "123",
        condition: "Used",
        seller: "Yard",
        currency: "USD",
        price: 75,
        url: "https://www.ebay.com/itm/123",
      },
    ],
  })),
  rrrQuery: vi.fn(async () => ({
    kind: "results",
    source: "browser",
    totalCount: 1,
    listings: [
      {
        source: "rrr",
        title: "Volvo XC90 · Voltage converter inverter · 36011534",
        itemId: "bdl122724-36011534-volvo-xc90-voltage-converter-inverter",
        condition: "Used",
        seller: "Växjö Bildemontering AB",
        sellerCountry: "SE",
        sellerCountryName: "Sweden",
        currency: "EUR",
        price: 949.08,
        url: "https://rrr.lt/en/used-part/bdl122724-36011534-volvo-xc90-voltage-converter-inverter",
        fitment: "Volvo XC90 2018",
        partNumber: "36011534",
        warrantyDays: 365,
        availability: "instant",
        imageUrl: null,
      },
    ],
  })),
}));
vi.mock("../src/storage", () => ({ storage: { addToWatchlist: add } }));
vi.mock("../src/lib/trpc", () => ({
  createTRPCClient: () => ({
    products: { searchEbay: { query }, searchRrr: { query: rrrQuery } },
  }),
}));
it("reviews a used OEM offer before adding the manual listing", async () => {
  render(<UsedParts onAdded={() => {}} />);
  fireEvent.change(screen.getByLabelText("OEM part number"), {
    target: { value: "81150-06B60" },
  });
  fireEvent.click(screen.getByText("Search used parts"));
  fireEvent.click(await screen.findByText("Review listing"));
  expect(add).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Add to watchlist"));
  await waitFor(() =>
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({
        category: "Used car parts",
        marketplace: expect.objectContaining({
          monitoringStatus: "manual",
          seller: "Yard",
        }),
      }),
    ),
  );
});

it("reviews an RRR offer and saves it with the EUR manual price", async () => {
  add.mockClear();
  render(<UsedParts onAdded={() => {}} />);
  fireEvent.change(screen.getByLabelText("OEM part number"), {
    target: { value: "36011726" },
  });
  fireEvent.click(screen.getByText("Search used parts"));
  fireEvent.click(await screen.findByText("Review RRR listing"));
  expect(add).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Add to watchlist"));
  await waitFor(() =>
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({
        category: "Used car parts",
        marketplace: expect.objectContaining({
          platform: "rrr",
          monitoringStatus: "manual",
          seller: "Växjö Bildemontering AB",
        }),
        listings: [expect.objectContaining({ currency: "EUR", price: 949.08 })],
      }),
    ),
  );
});
