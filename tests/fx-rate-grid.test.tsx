// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ width: 390 }));

vi.mock("react-native", () => ({
  Platform: { OS: "web" },
  useWindowDimensions: () => ({ width: state.width, height: 900 }),
  View: ({ children, accessibilityLabel }: any) => (
    <div aria-label={accessibilityLabel}>{children}</div>
  ),
  Text: ({ children }: any) => <span>{children}</span>,
}));
vi.mock("react-native-svg", () => ({
  default: ({ children }: any) => <svg>{children}</svg>,
  Polyline: () => null,
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    surface: "#fff",
    border: "#ddd",
    foreground: "#111",
    muted: "#888",
    success: "#0a0",
    error: "#f00",
    primary: "#00f",
    successText: "#0a0",
    errorText: "#f00",
  }),
}));

import { FxRateGrid } from "../components/rates/fx-rate-grid";

const rates = { USD: 1, EUR: 0.925379, GBP: 0.770878 };

beforeEach(() => {
  state.width = 390;
});
afterEach(cleanup);

describe("FxRateGrid responsive layout", () => {
  it("uses the compact list on phones", () => {
    render(
      <FxRateGrid currentRates={rates} history={{}} change={{}} />,
    );

    expect(screen.getByLabelText("Exchange rates list")).toBeTruthy();
    expect(screen.queryByLabelText("Exchange rates grid")).toBeNull();
    expect(screen.getByText("USD")).toBeTruthy();
    expect(screen.getByText("EUR")).toBeTruthy();
  });

  it("keeps the card grid on wider screens", () => {
    state.width = 800;
    render(
      <FxRateGrid currentRates={rates} history={{}} change={{}} />,
    );

    expect(screen.getByLabelText("Exchange rates grid")).toBeTruthy();
    expect(screen.queryByLabelText("Exchange rates list")).toBeNull();
    expect(screen.getAllByText("USD")).toHaveLength(1);
  });

  it("hides the dead change column when there is no history", () => {
    render(
      <FxRateGrid currentRates={rates} history={{}} change={{}} />,
    );

    expect(screen.queryByText("—")).toBeNull();
  });

  it("explains missing changes when history exists but is too short", () => {
    render(
      <FxRateGrid
        currentRates={rates}
        history={{ EUR: [0.9] }}
        change={{}}
      />,
    );

    expect(
      screen.getByText("Change history starts after the first hourly update."),
    ).toBeTruthy();
    expect(screen.queryByText("—")).toBeNull();
  });

  it("shows change values once history exists", () => {
    state.width = 800;
    render(
      <FxRateGrid
        currentRates={rates}
        history={{ EUR: [0.9, 0.93] }}
        change={{ EUR: 1.2 }}
      />,
    );

    expect(screen.queryByText(/Change history starts/)).toBeNull();
    expect(screen.getByText("+1.20%")).toBeTruthy();
  });

  it("renders all twelve currencies in either layout", () => {
    render(
      <FxRateGrid currentRates={rates} history={{}} change={{}} />,
    );
    for (const code of [
      "USD",
      "EUR",
      "GBP",
      "MYR",
      "AUD",
      "NZD",
      "CAD",
      "ZAR",
      "THB",
      "SGD",
      "HKD",
      "AED",
    ]) {
      expect(screen.getAllByText(code)).toHaveLength(1);
    }
  });
});
