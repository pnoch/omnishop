import { describe, expect, it } from "vitest";
import {
  buildSparklinePoints,
  formatFxRate,
} from "../components/rates/fx-display";

describe("fx display helpers", () => {
  it("keeps useful precision across the rate scale", () => {
    expect(formatFxRate(0.925379)).toBe("0.9254");
    expect(formatFxRate(4.146529)).toBe("4.147");
    expect(formatFxRate(161.429)).toBe("161.43");
    expect(formatFxRate(1)).toBe("1.000");
  });

  it("returns no points for fewer than two finite values", () => {
    expect(buildSparklinePoints([])).toBe("");
    expect(buildSparklinePoints([null, 1, null])).toBe("");
  });

  it("renders flat and rising series", () => {
    expect(buildSparklinePoints([1, 1])).toBe("0,11 56,11");
    expect(buildSparklinePoints([1, 2])).toBe("0,20 56,2");
    expect(buildSparklinePoints([1, 2], 48, 20)).toBe("0,16 48,2");
  });
});
