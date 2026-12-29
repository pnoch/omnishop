import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { it, expect, vi } from "vitest";
import { Search } from "../src/pages/Search";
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
      searchEbay: { query: async () => ({ kind: "empty" }) },
    },
  }),
}));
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
