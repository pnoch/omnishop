// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const report = vi.hoisted(() => vi.fn());

vi.mock("@/lib/client-error-report", () => ({ reportClientError: report }));
vi.mock("@/lib/error-navigation", () => ({ navigateAfterError: vi.fn(() => true) }));
vi.mock("@/hooks/use-colors", () => ({
  useColors: () => ({
    foreground: "#111",
    muted: "#888",
    primary: "#0F52BA",
    primaryText: "#0F52BA",
    error: "#f00",
    errorText: "#b91c1c",
    border: "#ddd",
    surface: "#fff",
    background: "#fff",
  }),
}));
vi.mock("@/components/ui/icon-symbol", () => ({ IconSymbol: () => <span /> }));
vi.mock("react-native", async () => {
  const R = await import("react");
  return {
    Platform: { OS: "ios", select: (o: Record<string, unknown>) => o.ios ?? o.default },
    View: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
    Text: ({ children }: { children?: React.ReactNode }) => <span>{children}</span>,
    Pressable: ({ children }: { children?: React.ReactNode }) => <button>{children}</button>,
  };
});
vi.mock("expo-haptics", () => ({
  impactAsync: vi.fn(),
  ImpactFeedbackStyle: { Light: "light" },
}));

import { RouteErrorBoundary } from "../components/route-error-boundary";

function Boom(): React.ReactElement {
  throw new Error("row rendering exploded");
}

afterEach(() => {
  cleanup();
  report.mockClear();
  // React logs boundary errors; keep the test output readable.
  vi.restoreAllMocks();
});

describe("RouteErrorBoundary", () => {
  it("reports the crash and shows a contained fallback", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <RouteErrorBoundary>
        <Boom />
      </RouteErrorBoundary>,
    );

    // The route's own fallback renders instead of the app-wide one.
    expect(screen.getByText(/row rendering exploded/)).toBeTruthy();
    expect(screen.getByText(/Try Again/)).toBeTruthy();
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0]![1]).toBe("route");
    consoleError.mockRestore();
  });
});
