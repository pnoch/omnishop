import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { UsedParts } from "../src/components/search/UsedParts";
import type { EbaySearchResult } from "../../shared/ebay-search";
const { add, query, rrrQuery, savedVehicles, settings } = vi.hoisted(() => ({
  savedVehicles: { list: [] as { id: string; year: string; make: string; model: string }[] },
  settings: { displayCurrency: "USD", shipToCountry: undefined as string | undefined },
  add: vi.fn(async () => true),
  query: vi.fn(async (): Promise<EbaySearchResult> => ({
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
        imageUrl: null,
        shipping: null,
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
        manufacturerNumber: "36011534",
        visibleNumbers: ["36011726"],
        warrantyDays: 365,
        availability: "instant",
        imageUrl: null,
      },
    ],
  })),
}));
vi.mock("../src/storage", () => ({
  storage: {
    addToWatchlist: add,
    getSettings: async () => settings,
    getSavedVehicles: async () => savedVehicles.list,
    addSavedVehicle: async (values: {
      Year?: string;
      Make?: string;
      Model?: string;
    }) => {
      const year = values.Year?.trim() ?? "";
      const make = values.Make?.trim() ?? "";
      const model = values.Model?.trim() ?? "";
      const id = `${year}|${make.toLowerCase()}|${model.toLowerCase()}`;
      savedVehicles.list = [
        { id, year, make, model },
        ...savedVehicles.list.filter((v) => v.id !== id),
      ];
      return savedVehicles.list;
    },
    removeSavedVehicle: async (id: string) => {
      savedVehicles.list = savedVehicles.list.filter((v) => v.id !== id);
      return savedVehicles.list;
    },
  },
}));
vi.mock("../src/lib/trpc", () => ({
  createTRPCClient: () => ({
    products: { searchEbay: { query }, searchRrr: { query: rrrQuery } },
  }),
}));
beforeEach(() => {
  settings.displayCurrency = "USD";
  settings.shipToCountry = undefined;
});
it("reviews a used OEM offer before adding the manual listing", async () => {
  render(<UsedParts onAdded={() => {}} />);
  fireEvent.change(screen.getByLabelText("OEM part number"), {
    target: { value: "81150-06B60" },
  });
  fireEvent.click(screen.getByText("Search used parts"));
  fireEvent.click(await screen.findByText("Review listing"));
  expect(
    screen.getByText("Possible match · Check OEM code"),
  ).toBeTruthy();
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

it("saves a vehicle, reuses it for another part and removes it", async () => {
  savedVehicles.list = [];
  query.mockClear();
  render(<UsedParts onAdded={() => {}} />);
  fireEvent.click(screen.getByText("By vehicle"));
  fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2018" } });
  fireEvent.change(screen.getByLabelText("Make"), { target: { value: "Ford" } });
  fireEvent.change(screen.getByLabelText("Model"), {
    target: { value: "Focus" },
  });
  fireEvent.change(screen.getByLabelText("Part name"), {
    target: { value: "headlight" },
  });
  fireEvent.click(screen.getByLabelText("Save vehicle"));
  expect(
    await screen.findByLabelText("Use saved vehicle 2018 Ford Focus"),
  ).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Part name"), {
    target: { value: "windscreen" },
  });
  fireEvent.change(screen.getByLabelText("Make"), { target: { value: "" } });
  fireEvent.click(
    screen.getByLabelText("Use saved vehicle 2018 Ford Focus"),
  );
  expect((screen.getByLabelText("Make") as HTMLInputElement).value).toBe("Ford");
  expect((screen.getByLabelText("Part name") as HTMLInputElement).value).toBe(
    "windscreen",
  );
  fireEvent.click(screen.getByText("Search used parts"));
  await waitFor(() =>
    expect(query).toHaveBeenCalledWith({
      query: "2018 Ford Focus windscreen",
      usedParts: true,
    }),
  );
  expect(
    screen.getByText("2018 Ford Focus windshield ↗"),
  ).toBeTruthy();
  expect(
    screen.getByText(/RRR live search accepts exact OEM part numbers/),
  ).toBeTruthy();
  fireEvent.click(
    screen.getByLabelText("Remove saved vehicle 2018 Ford Focus"),
  );
  await waitFor(() =>
    expect(
      screen.queryByLabelText("Use saved vehicle 2018 Ford Focus"),
    ).toBeNull(),
  );
});

it("requests destination eBay shipping and shows delivered totals", async () => {
  settings.shipToCountry = "TH";
  query.mockClear();
  query.mockResolvedValueOnce({
    kind: "results",
    source: "api",
    listings: [
      {
        title: "Shipped lamp",
        itemId: "201",
        condition: "Used",
        seller: "Yard",
        currency: "USD",
        price: 100,
        url: "https://www.ebay.com/itm/201",
        imageUrl: null,
        shipping: "20 USD",
        shippingQuote: {
          cost: 20,
          currency: "USD",
          type: "fixed",
          destination: "TH",
        },
      },
      {
        title: "Free lamp",
        itemId: "202",
        condition: "Used",
        seller: "Yard",
        currency: "USD",
        price: 110,
        url: "https://www.ebay.com/itm/202",
        imageUrl: null,
        shipping: "Free shipping",
        shippingQuote: {
          cost: 0,
          currency: "USD",
          type: "fixed",
          destination: "TH",
        },
      },
    ],
  });
  render(<UsedParts onAdded={() => {}} />);
  await act(async () => {
    await Promise.resolve();
  });
  fireEvent.change(screen.getByLabelText("OEM part number"), {
    target: { value: "81150-06B60" },
  });
  fireEvent.click(screen.getByText("Search used parts"));
  expect(
    await screen.findByText("Shipping $20.00 USD · estimate to TH"),
  ).toBeTruthy();
  expect(screen.getByText("Free shipping · estimate to TH")).toBeTruthy();
  expect(
    screen.getAllByText(/Est\. item \+ shipping .* to TH/).length,
  ).toBeGreaterThan(0);
  expect(query).toHaveBeenCalledWith({
    query: "81150-06B60",
    usedParts: true,
    shipToCountry: "TH",
  });
  fireEvent.click(screen.getByText("Sort by delivered total"));
  const links = screen.getAllByRole("link").map((link) => link.textContent);
  expect(links.indexOf("Free lamp")).toBeLessThan(
    links.indexOf("Shipped lamp"),
  );
});

it("reviews an RRR offer and saves it with the EUR manual price", async () => {
  add.mockClear();
  render(<UsedParts onAdded={() => {}} />);
  fireEvent.change(screen.getByLabelText("OEM part number"), {
    target: { value: "36011726" },
  });
  fireEvent.click(screen.getByText("Search used parts"));
  expect(
    await screen.findByText("Donor vehicle: Volvo XC90 2018"),
  ).toBeTruthy();
  expect(
    screen.getByText(/Manufacturer: 36011534 · Visible: 36011726/),
  ).toBeTruthy();
  expect(
    screen.getByText("Visible listing code matches search · Fitment unverified"),
  ).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Extra costs in EUR/), {
    target: { value: "50,92" },
  });
  expect(screen.getByText(/Delivered estimate: .*1,?000/)).toBeTruthy();
  fireEvent.click(screen.getByText("Review RRR listing"));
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
