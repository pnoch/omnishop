import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { AppSettings } from "../../lib/types";
import { LandedCostSection } from "../src/components/settings/landed-cost-section";

const settings = {
  theme: "auto",
  displayCurrency: "USD",
  checkInterval: "manual",
  shipToCountry: "TH",
  taxExempt: false,
  includeImportEstimate: false,
} as unknown as AppSettings;

describe("LandedCostSection", () => {
  it("saves warehouse rates separately from the final destination", () => {
    const update = vi.fn();
    render(<LandedCostSection settings={settings} update={update} />);
    fireEvent.change(screen.getByLabelText("Add warehouse country"), {target:{value:"SG"}});
    fireEvent.change(screen.getByLabelText("Singapore flat fee"), {target:{value:"5"}});
    fireEvent.change(screen.getByLabelText("Singapore per kg"), {target:{value:"2"}});
    fireEvent.click(screen.getByText("Save forwarding countries"));
    expect(update).toHaveBeenCalledWith({forwardersByDestination:{TH:[{country:"SG",currency:"USD",flat:5,perKg:2}]}});
  });
  it("shows the configured destination", () => {
    render(<LandedCostSection settings={settings} update={() => {}} />);
    expect(screen.getByLabelText("Ship to country")).toHaveValue("TH");
  });

  it("saves a country and can fall back to the shipping region", () => {
    const update = vi.fn();
    render(<LandedCostSection settings={settings} update={update} />);
    const select = screen.getByLabelText("Ship to country");

    fireEvent.change(select, { target: { value: "SG" } });
    expect(update).toHaveBeenCalledWith({ shipToCountry: "SG" });

    fireEvent.change(select, { target: { value: "" } });
    expect(update).toHaveBeenCalledWith({ shipToCountry: undefined });
  });

  it("toggles tax exemption and import estimates", () => {
    const update = vi.fn();
    render(<LandedCostSection settings={settings} update={update} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Tax exempt" }));
    expect(update).toHaveBeenCalledWith({ taxExempt: true });

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Include import estimate" }),
    );
    expect(update).toHaveBeenCalledWith({ includeImportEstimate: true });
  });
});
