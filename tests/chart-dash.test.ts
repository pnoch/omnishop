import { describe, expect, it } from "vitest";
import { chartDashPattern, CHART_COLORS, distributorColor } from "../shared/src/compare-utils";

describe("chartDashPattern", () => {
  it("gives the first series a solid line and later series distinct dashes", () => {
    expect(chartDashPattern(0)).toBeUndefined();
    const rest = [1, 2, 3, 4].map(chartDashPattern);
    expect(new Set(rest).size).toBe(rest.length);
    expect(rest.every((value) => typeof value === "string")).toBe(true);
  });

  it("wraps for more series than patterns and tolerates negatives", () => {
    expect(chartDashPattern(5)).toBe(chartDashPattern(0));
    // Unknown indices must still produce a usable pattern, never undefined.
    expect(typeof chartDashPattern(-1)).toBe("string");
    // Math.abs(-1) % 5 === 1, so a negative index lands on pattern 1.
    expect(chartDashPattern(-1)).toBe(chartDashPattern(1));
  });

  it("distinguishes series that hash to the same colour", () => {
    // Two ids can collide on colour; the index-based dash keeps them apart.
    const ids = ["server2u-my", "getic-gr", "mikrotikstore-de", "linitx-uk"];
    const colors = ids.map(distributorColor);
    expect(CHART_COLORS).toContain(colors[0]!);
    const dashes = ids.map((_, i) => chartDashPattern(i));
    expect(new Set(dashes).size).toBeGreaterThan(1);
  });
});
