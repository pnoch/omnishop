import { describe, expect, it } from "vitest";
import { PRODUCT_CATALOG } from "@shared/catalog";
import {
  PREVIEW_LIMIT,
  sortPreviewByStock,
} from "../lib/search-preview";

describe("preview ordering", () => {
  it("caps the preview at 10 items", () => {
    expect(PREVIEW_LIMIT).toBe(10);
    const preview = sortPreviewByStock(PRODUCT_CATALOG).slice(0, PREVIEW_LIMIT);
    expect(preview.length).toBeLessThanOrEqual(10);
  });

  it("keeps unquoted products in catalog order, including those with demo data", () => {
    const input = [{ id: "unknown" }, { id: "mikrotik-crs804-4ddq-hrm" }];
    expect(sortPreviewByStock(input)).toEqual(input);
  });

  it("prioritizes supplied in-stock offers without mutating the input", () => {
    const first = { id: "unknown" };
    const second: { id: string; listings: { stockStatus: "in_stock" }[] } = { id: "quoted", listings: [{ stockStatus: "in_stock" }] };
    const input = [first, second];
    expect(sortPreviewByStock(input)).toEqual([second, first]);
    expect(input).toEqual([first, second]);
  });
});
