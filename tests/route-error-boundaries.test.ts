import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const APP_DIR = "app";

// Layouts are not screens, and the theme lab is a developer playground that is
// not reachable from the UI.
const EXCLUDED = new Set([
  "app/_layout.tsx",
  "app/(tabs)/_layout.tsx",
  "app/dev/theme-lab.tsx",
]);

function routeFiles(dir = APP_DIR): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...routeFiles(full));
    else if (entry.endsWith(".tsx") && !entry.startsWith("_")) out.push(full);
  }
  return out;
}

/**
 * A screen without its own boundary falls back to the app-wide one, which
 * replaces the entire shell — so a bug in one screen blanks the app. Every
 * route therefore has to export RouteErrorBoundary as `ErrorBoundary`.
 */
describe("route error boundaries", () => {
  const routes = routeFiles().filter(
    (file) => !EXCLUDED.has(file) && !/_components\.tsx$/.test(file),
  );

  it("finds the expected route modules", () => {
    expect(routes.length).toBeGreaterThan(20);
    expect(routes.some((f) => f.endsWith("watchlist.tsx"))).toBe(true);
  });

  it("every route exports an error boundary", () => {
    const missing = routes.filter((file) => {
      const src = readFileSync(file, "utf8");
      return !(
        src.includes("RouteErrorBoundary") &&
        /export\s*\{[^}]*RouteErrorBoundary as ErrorBoundary/.test(src)
      );
    });
    expect(missing).toEqual([]);
  });
});
