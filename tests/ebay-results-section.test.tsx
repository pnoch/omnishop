// @vitest-environment jsdom
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EbaySearchResult } from "../shared/ebay-search";

const state = vi.hoisted(() => ({
  fetch: vi.fn(),
  openURL: vi.fn(),
  settings: { displayCurrency: "USD", shipToCountry: undefined as string | undefined },
}));
vi.mock("@/lib/server-marketplace", () => ({ fetchEbaySearch: state.fetch }));
vi.mock("@/lib/storage", () => ({
  getSettings: vi.fn(async () => state.settings),
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    foreground: "#111",
    muted: "#888",
    primary: "#00f",
    border: "#ddd",
    surface: "#fff",
  }),
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => null }));
vi.mock("react-native", async () => {
  const React = await import("react");
  return {
    View: ({
      children,
      accessibilityLabel,
    }: {
      children?: React.ReactNode;
      accessibilityLabel?: string;
    }) => <div aria-label={accessibilityLabel}>{children}</div>,
    Text: ({ children }: { children?: React.ReactNode }) => (
      <span>{children}</span>
    ),
    Image: () => null,
    ActivityIndicator: () => <span>loading</span>,
    Linking: {
      openURL: (url: string) => {
        state.openURL(url);
        return Promise.resolve();
      },
    },
    Platform: { OS: "android" },
    TouchableOpacity: ({
      children,
      onPress,
      accessibilityLabel,
    }: {
      children?: React.ReactNode;
      onPress: () => void;
      accessibilityLabel: string;
    }) => (
      <button aria-label={accessibilityLabel} onClick={onPress}>
        {children}
      </button>
    ),
  };
});
import { EbayResultsSection } from "../components/search/ebay-results-section";

const listing = {
  itemId: "178212205608",
  title: "RTX5090",
  url: "https://www.ebay.com/itm/178212205608",
  price: 1200,
  currency: "USD",
  condition: "New",
  seller: "seller",
  shipping: null,
  imageUrl: null,
};
const result: EbaySearchResult = {
  kind: "results",
  source: "api",
  listings: [listing],
};

async function debounce() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(700);
  });
}

describe("eBay inline search", () => {
  it('uses the active vehicle refinement for the US link', async()=>{
    render(<EbayResultsSection query="2017 Volvo XC90 ERAD" usedParts onTrack={()=>{}}/>);
    await debounce();
    fireEvent.click(screen.getByLabelText('Search for 2017 Volvo XC90 electric rear axle drive'));
    await debounce();
    fireEvent.click(screen.getByLabelText('Open used parts on eBay'));
    expect(state.openURL).toHaveBeenCalledWith(expect.stringContaining('XC90%20electric%20rear%20axle%20drive'));
  });
  it("sorts loaded offers by converted price, identifies partial coverage and opens the original site", async () => {
    state.fetch.mockResolvedValueOnce({
      ...result,
      unavailableMarkets: ["AU"],
      listings: [
        listing,
        {
          ...listing,
          itemId: "42",
          title: "UK router",
          market: "GB",
          country: "DE",
          regionalUrl: "https://www.ebay.co.uk/itm/42",
          price: 2000,
          currency: "THB",
        },
      ],
    });
    render(<EbayResultsSection query="router" onTrack={() => {}} />);
    await debounce();
    fireEvent.click(screen.getByLabelText("Lowest item price"));
    expect(
      screen
        .getAllByLabelText(/^Track eBay listing/)[0]
        .getAttribute("aria-label"),
    ).toBe("Track eBay listing UK router");
    expect(screen.getByText(/Unavailable: AU/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Open listing UK router"));
    expect(state.openURL).toHaveBeenCalledWith("https://www.ebay.co.uk/itm/42");
  });
  it("opens regional used parts searches when live listings fail", async () => {
    state.fetch.mockResolvedValueOnce({
      kind: "unavailable",
      reason: "blocked",
    });
    render(
      <EbayResultsSection query="Volvo ERAD" usedParts onTrack={() => {}} />,
    );
    await debounce();
    fireEvent.click(screen.getByLabelText("Search eBay UK"));
    expect(state.openURL).toHaveBeenCalledWith(
      expect.stringContaining("www.ebay.co.uk/sch/i.html?_nkw=Volvo%20ERAD"),
    );
  });
  it("requests destination shipping and sorts by delivered total", async () => {
    state.settings = { displayCurrency: "USD", shipToCountry: "TH" };
    state.fetch.mockResolvedValueOnce({
      kind: "results",
      source: "api",
      listings: [
        {
          ...listing,
          itemId: "expensive",
          title: "Shipped camera",
          price: 100,
          currency: "USD",
          shipping: "20 USD",
          shippingQuote: {
            cost: 20,
            currency: "USD",
            type: "fixed",
            destination: "TH",
          },
        },
        {
          ...listing,
          itemId: "free",
          title: "Free camera",
          price: 110,
          currency: "USD",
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
    render(<EbayResultsSection query="camera" onTrack={() => {}} />);
    await act(async () => {
      await Promise.resolve();
    });
    await debounce();
    expect(state.fetch).toHaveBeenCalledWith("camera", { shipToCountry: "TH" });
    expect(
      screen.getByText("Shipping $20.00 USD · estimate to TH"),
    ).toBeTruthy();
    expect(screen.getByText("Free shipping · estimate to TH")).toBeTruthy();
    expect(
      screen.getAllByText(/Est\. item \+ shipping .* to TH/).length,
    ).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText("Sort by delivered total"));
    expect(
      screen
        .getAllByLabelText(/^Track eBay listing/)[0]
        .getAttribute("aria-label"),
    ).toBe("Track eBay listing Free camera");
  });

  it("keeps only used offers when the server still returns mixed conditions", async () => {
    state.fetch.mockResolvedValueOnce({
      ...result,
      listings: [
        listing,
        { ...listing, title: "Lamp", condition: "Pre-Owned" },
      ],
    });
    const track = vi.fn();
    render(<EbayResultsSection query="Camry lamp" usedParts onTrack={track} />);
    await debounce();
    expect(state.fetch).toHaveBeenCalledWith("Camry lamp", { usedParts: true });
    expect(screen.queryByLabelText("Track eBay listing RTX5090")).toBeNull();
    fireEvent.click(screen.getByLabelText("Track eBay listing Lamp"));
    expect(track).toHaveBeenCalledWith(
      expect.objectContaining({ partSearch: "Camry lamp" }),
    );
  });
  it("labels OEM codes found in used-parts titles separately from possible matches", async () => {
    state.fetch.mockResolvedValueOnce({
      ...result,
      listings: [
        {
          ...listing,
          itemId: "exact",
          title: "Lamp OEM 81150-06B60",
          condition: "Used",
        },
        {
          ...listing,
          itemId: "possible",
          title: "Lamp assembly",
          condition: "Used",
        },
      ],
    });
    render(
      <EbayResultsSection
        query="81150 06B60"
        usedParts
        partMode="oem"
        onTrack={() => {}}
      />,
    );
    await debounce();
    expect(
      screen.getByText("OEM code in title · Fitment unverified"),
    ).toBeTruthy();
    expect(screen.getByText("Possible match · Check OEM code")).toBeTruthy();
  });
  it("explains a missing backend without offering a pointless retry", async () => {
    state.fetch.mockResolvedValueOnce({
      kind: "unavailable",
      reason: "not_configured",
    });
    render(<EbayResultsSection query="msi dgx spark" onTrack={() => {}} />);
    await debounce();
    expect(
      screen.getByText(/no reachable API server was configured/),
    ).toBeTruthy();
    expect(screen.queryByLabelText("Retry eBay search")).toBeNull();
  });
  beforeEach(() => {
    vi.useFakeTimers();
    state.fetch.mockReset();
    state.openURL.mockReset();
    state.settings = { displayCurrency: "USD", shipToCountry: undefined };
    state.fetch.mockResolvedValue(result);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("searches the entered keyword and tracks the selected offer without pasting", async () => {
    const track = vi.fn();
    render(<EbayResultsSection query="rtx5090" onTrack={track} />);
    await debounce();
    expect(state.fetch).toHaveBeenCalledWith("rtx5090");
    fireEvent.click(screen.getByLabelText("Track eBay listing RTX5090"));
    expect(track).toHaveBeenCalledWith(listing);
    expect(screen.getByText("Seller: seller")).toBeTruthy();
    // Listings without a photo still get the branded placeholder.
    expect(screen.getByLabelText("Product image unavailable")).toBeTruthy();
  });

  it("shows the converted amount for a listing priced in another currency", async () => {
    const thb = {
      ...listing,
      itemId: "thb-1",
      title: "CRS328",
      price: 3450,
      currency: "THB",
    };
    state.fetch.mockResolvedValueOnce({
      kind: "results",
      source: "api",
      listings: [thb],
    });
    render(<EbayResultsSection query="crs328" onTrack={() => {}} />);
    await debounce();
    expect(screen.getByText("฿3,450.00")).toBeTruthy();
    expect(screen.getByText("≈ $100.00")).toBeTruthy();
  });

  it("shows an outage with Retry instead of claiming no matches", async () => {
    state.fetch.mockResolvedValueOnce({
      kind: "unavailable",
      reason: "blocked",
    });
    render(<EbayResultsSection query="rtx5090" onTrack={() => {}} />);
    await debounce();
    expect(screen.queryByText("No eBay matches for this search.")).toBeNull();
    fireEvent.click(screen.getByLabelText("Retry eBay search"));
    await debounce();
    expect(state.fetch).toHaveBeenCalledTimes(2);
    expect(state.fetch).toHaveBeenLastCalledWith("rtx5090", { force: true });
    expect(screen.getByText("RTX5090")).toBeTruthy();
  });

  it("does not blame the connection when eBay rejects server credentials", async () => {
    state.fetch.mockResolvedValueOnce({
      kind: "unavailable",
      reason: "credentials",
    });
    render(<EbayResultsSection query="rtx5090" onTrack={() => {}} />);
    await debounce();
    expect(screen.getByText(/temporarily unavailable/i)).toBeTruthy();
    expect(screen.queryByText(/check your connection/i)).toBeNull();
  });

  it("offers a direct eBay search when the page fallback is blocked", async () => {
    state.fetch.mockResolvedValueOnce({
      kind: "unavailable",
      reason: "blocked",
    });
    render(<EbayResultsSection query="crs326" onTrack={() => {}} />);
    await debounce();
    fireEvent.click(screen.getByLabelText("Open this search on eBay"));
    expect(state.openURL).toHaveBeenCalledWith(
      "https://www.ebay.com/sch/i.html?_nkw=crs326",
    );
  });

  it("does not search pasted URLs", async () => {
    render(
      <EbayResultsSection
        query="https://www.ebay.com/itm/178212205608"
        onTrack={() => {}}
      />,
    );
    await debounce();
    expect(state.fetch).not.toHaveBeenCalled();
  });

  it("ignores an old query that finishes after newer results", async () => {
    let resolveOld: (value: EbaySearchResult) => void = () => {};
    state.fetch.mockImplementationOnce(
      () =>
        new Promise<EbaySearchResult>((resolve) => {
          resolveOld = resolve;
        }),
    );
    const view = render(
      <EbayResultsSection query="router" onTrack={() => {}} />,
    );
    await debounce();
    view.rerender(<EbayResultsSection query="rtx5090" onTrack={() => {}} />);
    await debounce();
    await act(async () => {
      resolveOld({ kind: "empty", source: "api" });
    });
    expect(screen.getByText("RTX5090")).toBeTruthy();
    expect(screen.queryByText("No eBay matches for this search.")).toBeNull();
  });
});
