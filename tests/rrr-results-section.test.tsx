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
import type { RrrSearchListing, RrrSearchResult } from "../shared/rrr-search";

const state = vi.hoisted(() => ({ fetch: vi.fn(), openURL: vi.fn() }));
vi.mock("@/lib/server-marketplace", () => ({ fetchRrrSearch: state.fetch }));
vi.mock("@/lib/storage", () => ({
  getSettings: vi.fn(async () => ({ displayCurrency: "USD" })),
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    foreground: "#111",
    muted: "#888",
    primary: "#00f",
    border: "#ddd",
    surface: "#fff",
    primaryText: "#00f",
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
    TextInput: ({ value, onChangeText, accessibilityLabel }: {
      value: string;
      onChangeText: (value: string) => void;
      accessibilityLabel: string;
    }) => <input aria-label={accessibilityLabel} value={value} onChange={event => onChangeText(event.target.value)} />,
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
import { RrrResultsSection } from "../components/search/rrr-results-section";

const listing: RrrSearchListing = {
  source: "rrr",
  itemId: "bdl122724-36011534-volvo-xc90-voltage-converter-inverter",
  title: "Volvo XC90 · Voltage converter inverter · 36011534",
  url: "https://rrr.lt/en/used-part/bdl122724-36011534-volvo-xc90-voltage-converter-inverter",
  imageUrl: null,
  price: 949.08,
  currency: "EUR",
  condition: "Used",
  seller: "Växjö Bildemontering AB",
  sellerCountry: "SE",
  sellerCountryName: "Sweden",
  fitment: "Volvo XC90 2018, 235kw, 1969cm3 B4204T35",
  partNumber: "36011534",
  visibleNumbers: ["36011726"],
  warrantyDays: 365,
  availability: "instant",
};
const result: RrrSearchResult = {
  kind: "results",
  source: "browser",
  totalCount: 77,
  listings: [listing],
};
const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe("RRR inline results", () => {
  beforeEach(() => {
    state.fetch.mockReset();
    state.openURL.mockReset();
  });
  afterEach(() => cleanup());

  it("shows RRR offers and tracks the selected listing with its part search", async () => {
    state.fetch.mockResolvedValueOnce(result);
    const track = vi.fn();
    render(<RrrResultsSection partNumber="36011726" onTrack={track} />);
    await flush();
    expect(state.fetch).toHaveBeenCalledWith("36011726", undefined);
    expect(screen.getByText(listing.title)).toBeTruthy();
    expect(screen.getByText("Växjö Bildemontering AB · Sweden")).toBeTruthy();
    expect(screen.getByText(/€949\.08/)).toBeTruthy();
    expect(screen.getByText(/Showing 1 of 77 offers/)).toBeTruthy();
    expect(screen.getByText(`Donor vehicle: ${listing.fitment}`)).toBeTruthy();
    expect(
      screen.getByText("Visible listing code matches search · Fitment unverified"),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Extra costs in EUR/), {target:{value:"10"}});
    expect(screen.getByText("Delivered estimate: €959.08")).toBeTruthy();
    fireEvent.click(
      screen.getByLabelText(`Track RRR listing ${listing.title}`),
    );
    expect(track).toHaveBeenCalledWith({ ...listing, partSearch: "36011726" });
  });

  it("keeps listings without the searched code marked for checking", async () => {
    state.fetch.mockResolvedValueOnce({
      ...result,
      listings: [
        {
          ...listing,
          manufacturerNumber: "36011534",
          visibleNumbers: ["99999999"],
          partNumber: "36011534",
        },
      ],
    });
    render(<RrrResultsSection partNumber="36011726" onTrack={() => {}} />);
    await flush();
    expect(
      screen.getByText("Check OEM code against search · Fitment unverified"),
    ).toBeTruthy();
  });

  it("opens the individual RRR listing for inspection", async () => {
    state.fetch.mockResolvedValueOnce(result);
    render(<RrrResultsSection partNumber="36011726" onTrack={() => {}} />);
    await flush();
    fireEvent.click(screen.getByLabelText(`Open RRR listing ${listing.title}`));
    expect(state.openURL).toHaveBeenCalledWith(listing.url);
  });

  it("offers the direct RRR link when live search is unavailable", async () => {
    state.fetch.mockResolvedValueOnce({
      kind: "unavailable",
      reason: "blocked",
    });
    render(<RrrResultsSection partNumber="36011726" onTrack={() => {}} />);
    await flush();
    expect(screen.getByText(/blocking automated searches/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Open RRR used-parts search"));
    expect(state.openURL).toHaveBeenCalledWith(
      "https://rrr.lt/en/search?q=36011726&exact=1",
    );
  });
});
