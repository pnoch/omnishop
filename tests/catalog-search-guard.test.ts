import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

const SEARCH_SURFACES = [
  "app/search.tsx",
  "desktop/src/pages/Search.tsx",
  "desktop/src/hooks/use-search-data.ts",
];

describe("shared search options", () => {
  it("keeps catalog matching shared", async () => {
    const text = await readFile("shared/src/catalog.ts", "utf8");
    expect(text).toContain("SEARCH_OPTIONS");
    expect(text).toContain("searchCatalog");
    expect(text).not.toContain("searchCatalogFuzzy");
    expect(text).not.toContain("searchCatalogAsync");
  });
  it.each([
    "components/search/search-list-header.tsx",
    "desktop/src/components/search-chrome.tsx",
  ])("does not offer price sorting without prices in %s", async (file) => {
    expect(await readFile(file, "utf8")).not.toContain('label: "Price"');
  });
  for (const f of SEARCH_SURFACES) {
    it(`${f} uses shared options with no inline keys`, async () => {
      const text = await readFile(f, "utf8");
      expect(text).not.toContain('name: "modelNumber"');
    });
  }
  for (const f of ["desktop/src/hooks/use-search-data.ts"]) {
    it(`${f} defers the search query`, async () => {
      const text = await readFile(f, "utf8");
      expect(text).toContain("useDeferredValue");
    });
  }
});
