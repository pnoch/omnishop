import { it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProductHeader } from "../src/components/product/ProductHeader";
import { PRODUCT_CATALOG } from "@shared/catalog";
it("labels the item price separately from shipping and uses the exact catalog photo", () => {
  const product = {
    ...PRODUCT_CATALOG[0],
    isWatched: true,
    addedAt: "2026-01-01",
    lastRefreshed: "2026-01-01",
    listings: [],
  };
  const { container } = render(
    <ProductHeader
      product={product}
      bestDeal={null}
      bestDistributor={null}
      headerConversion={null}
      displayCurrency="USD"
      visibleListings={[]}
      best={{ price: 200, currency: "USD" }}
      onBack={vi.fn()}
      onEdit={vi.fn()}
    />,
  );
  expect(screen.getByText(/before shipping/i)).toBeTruthy();
  expect(container.querySelector("img")?.src).toMatch(/^data:image\/webp/);
});
