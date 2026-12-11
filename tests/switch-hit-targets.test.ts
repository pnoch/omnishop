import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

// A 40x20 Switch is below the 44px touch guideline. Every switch must carry
// hitSlop so the effective target is at least 44px tall. The layout gate
// measures buttons, not switches, so this is the guard for that gap.
function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file, out);
    else if (entry.name.endsWith(".tsx")) out.push(file);
  }
  return out;
}

describe("switch touch targets", () => {
  it("gives every Switch a hitSlop", () => {
    const files = [...walk("app"), ...walk("components")];
    let switches = 0;
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const tag of source.match(/<Switch\b[^>]*>/g) ?? []) {
        switches += 1;
        expect(tag, `${file}: <Switch> without hitSlop`).toContain("hitSlop");
      }
    }
    expect(switches).toBeGreaterThan(0);
  });
});
