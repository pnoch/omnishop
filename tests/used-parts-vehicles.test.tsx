// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  list: [] as { id: string; year: string; make: string; model: string }[],
  recent: [] as {
    id: string;
    year: string;
    make: string;
    model: string;
    partName: string;
  }[],
}));

vi.mock("@/lib/storage", () => ({
  getRecentVehicleSearches: async () => state.recent,
  recordRecentVehicleSearch: async (values: {
    Year?: string;
    Make?: string;
    Model?: string;
    "Part name"?: string;
  }) => {
    const year = values.Year?.trim() ?? "";
    const make = values.Make?.trim() ?? "";
    const model = values.Model?.trim() ?? "";
    const partName = values["Part name"]?.trim() ?? "";
    if (!year || !make || !model || !partName) return state.recent;
    const id = `${year}|${make.toLowerCase()}|${model.toLowerCase()}|${partName.toLowerCase()}`;
    state.recent = [
      { id, year, make, model, partName },
      ...state.recent.filter((entry) => entry.id !== id),
    ].slice(0, 4);
    return state.recent;
  },
  removeRecentVehicleSearch: async (id: string) => {
    state.recent = state.recent.filter((entry) => entry.id !== id);
    return state.recent;
  },
  getSavedVehicles: async () => state.list,
  addSavedVehicle: async (values: {
    Year?: string;
    Make?: string;
    Model?: string;
  }) => {
    const year = values.Year?.trim() ?? "";
    const make = values.Make?.trim() ?? "";
    const model = values.Model?.trim() ?? "";
    const id = `${year}|${make.toLowerCase()}|${model.toLowerCase()}`;
    state.list = [
      { id, year, make, model },
      ...state.list.filter((v) => v.id !== id),
    ];
    return state.list;
  },
  removeSavedVehicle: async (id: string) => {
    state.list = state.list.filter((v) => v.id !== id);
    return state.list;
  },
}));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    foreground: "#111",
    muted: "#888",
    primary: "#00f",
    primaryText: "#00f",
    background: "#fff",
    border: "#ddd",
    surface: "#fff",
  }),
}));
vi.mock("@/lib/listing-utils", () => ({ openListingUrl: vi.fn() }));
vi.mock("@/components/search/ebay-results-section", () => ({
  EbayResultsSection: () => null,
}));
vi.mock("@/components/search/rrr-results-section", () => ({
  RrrResultsSection: () => null,
}));
vi.mock("@/components/search/web-discovery", () => ({
  WebDiscoveryPanel: () => null,
}));
vi.mock("react-native", async () => {
  const React = await import("react");
  return {
    Keyboard: { dismiss: vi.fn() },
    ScrollView: ({ children }: { children?: React.ReactNode }) => (
      <div>{children}</div>
    ),
    View: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
    Text: ({ children }: { children?: React.ReactNode }) => <span>{children}</span>,
    TextInput: ({
      accessibilityLabel,
      value,
      onChangeText,
    }: {
      accessibilityLabel: string;
      value: string;
      onChangeText: (text: string) => void;
    }) => (
      <input
        aria-label={accessibilityLabel}
        value={value}
        onChange={(e) => onChangeText(e.target.value)}
      />
    ),
    Pressable: ({
      children,
      accessibilityLabel,
      onPress,
      disabled,
    }: {
      children?: React.ReactNode;
      accessibilityLabel?: string;
      onPress?: () => void;
      disabled?: boolean;
    }) => (
      <button
        type="button"
        aria-label={accessibilityLabel}
        disabled={disabled}
        onClick={onPress}
      >
        {children}
      </button>
    ),
  };
});
import { UsedPartsSearch } from "../components/search/used-parts-search";

afterEach(() => {
  cleanup();
  state.list = [];
  state.recent = [];
});

it("saves a vehicle, reuses it for another part and removes it", async () => {
  render(
    <UsedPartsSearch
      onTrack={() => {}}
      onTrackRrr={() => {}}
    />,
  );
  fireEvent.click(screen.getByLabelText("By vehicle"));
  fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2018" } });
  fireEvent.change(screen.getByLabelText("Make"), { target: { value: "Ford" } });
  fireEvent.change(screen.getByLabelText("Model"), { target: { value: "Focus" } });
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
  fireEvent.click(screen.getByLabelText("Use saved vehicle 2018 Ford Focus"));
  expect((screen.getByLabelText("Make") as HTMLInputElement).value).toBe("Ford");
  expect((screen.getByLabelText("Part name") as HTMLInputElement).value).toBe(
    "windscreen",
  );
  expect(screen.getByText("Using 2018 Ford Focus")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Remove saved vehicle 2018 Ford Focus"));
  await waitFor(() =>
    expect(
      screen.queryByLabelText("Use saved vehicle 2018 Ford Focus"),
    ).toBeNull(),
  );
  expect(screen.getByText("2018 Ford Focus removed")).toBeTruthy();
});

it("remembers a recent vehicle search and resumes all fields in one tap", async () => {
  const submit = vi.fn();
  render(
    <UsedPartsSearch
      onSubmit={submit}
      onTrack={() => {}}
      onTrackRrr={() => {}}
    />,
  );
  fireEvent.click(screen.getByLabelText("By vehicle"));
  fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2018" } });
  fireEvent.change(screen.getByLabelText("Make"), { target: { value: "Ford" } });
  fireEvent.change(screen.getByLabelText("Model"), { target: { value: "Focus" } });
  fireEvent.change(screen.getByLabelText("Part name"), {
    target: { value: "headlight" },
  });
  fireEvent.click(screen.getByLabelText("Search used parts"));
  expect(submit).toHaveBeenCalledWith("2018 Ford Focus headlight", {
    mode: "vehicle",
    values: {
      Year: "2018",
      Make: "Ford",
      Model: "Focus",
      "Part name": "headlight",
    },
  });
  const chip = await screen.findByLabelText(
    "Use recent search 2018 Ford Focus · headlight",
  );
  fireEvent.change(screen.getByLabelText("Year"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Part name"), {
    target: { value: "windscreen" },
  });
  fireEvent.click(chip);
  expect((screen.getByLabelText("Year") as HTMLInputElement).value).toBe("2018");
  expect((screen.getByLabelText("Make") as HTMLInputElement).value).toBe("Ford");
  expect((screen.getByLabelText("Model") as HTMLInputElement).value).toBe("Focus");
  expect((screen.getByLabelText("Part name") as HTMLInputElement).value).toBe(
    "headlight",
  );
  expect(screen.getByText("Using 2018 Ford Focus · headlight")).toBeTruthy();
  fireEvent.click(
    screen.getByLabelText("Remove recent search 2018 Ford Focus · headlight"),
  );
  await waitFor(() =>
    expect(
      screen.queryByLabelText("Use recent search 2018 Ford Focus · headlight"),
    ).toBeNull(),
  );
});
