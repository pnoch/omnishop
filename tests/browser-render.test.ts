import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  fetch: vi.fn(
    async (_url: string, _options?: { timeoutMs?: number }) =>
      "<html>ok</html>",
  ),
}));
vi.mock("../lib/scrapers/browser", () => ({ fetchWithBrowser: state.fetch }));

import { renderWithBrowser } from "../server/browser-render";

describe("renderWithBrowser", () => {
  it("uses a bounded default timeout and accepts a per-call timeout", async () => {
    await renderWithBrowser("https://example.test/default");
    expect(state.fetch).toHaveBeenLastCalledWith(
      "https://example.test/default",
      { timeoutMs: 20_000 },
    );
    await renderWithBrowser("https://example.test/rrr", 40_000);
    expect(state.fetch).toHaveBeenLastCalledWith("https://example.test/rrr", {
      timeoutMs: 40_000,
    });
  });
});
