import { describe, expect, it } from "vitest";
import {
  groups,
  parseSection,
  sectionAt,
  groupFor,
} from "@/components/settings/navigation";

describe("Settings navigation", () => {
  it("keeps every existing deep link and selects its group", () => {
    expect(groups.map((group) => group.label)).toEqual([
      "Account",
      "Shopping & delivery",
      "Notifications",
      "Appearance",
      "Advanced",
    ]);
    for (const [anchor, label] of Object.entries({
      account: "Account",
      connection: "Account",
      shipping: "Shopping & delivery",
      monitoring: "Shopping & delivery",
      notifications: "Notifications",
      display: "Appearance",
      advanced: "Advanced",
      data: "Advanced",
      about: "Advanced",
    })) {
      const section = parseSection(anchor);
      expect(section).toBe(anchor);
      expect(section && groupFor(section).label).toBe(label);
    }
    expect(parseSection("unknown")).toBeNull();
  });

  it("uses the nearest measured anchor regardless of layout event order", () => {
    const offsets = {
      shipping: 250,
      connection: 100,
      notifications: 500,
      account: 0,
    };
    expect(sectionAt(offsets, 258)).toBe("shipping");
    expect(sectionAt(offsets, 101)).toBe("connection");
  });
});
