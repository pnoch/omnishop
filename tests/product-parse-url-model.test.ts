import { describe, expect, it, vi, afterEach } from "vitest";

const undiciFetchMock = vi.hoisted(() => vi.fn());

vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async () => [{ address: "93.184.216.34", family: 4 }]),
}));

// Pinned requests go through undici's fetch (an undici 8 Agent cannot dispatch
// through Node's built-in fetch), so stub that module rather than globalThis.
vi.mock("undici", async (importOriginal) => {
  const actual = await importOriginal<typeof import("undici")>();
  return { ...actual, fetch: undiciFetchMock };
});

import { parseProductText } from "../server/product-parse";

function htmlResponse(html: string) {
  return {
    ok: true,
    status: 200,
    text: async () => html,
  } as unknown as Response;
}

const MIKROTIK_HTML = `<!doctype html><html><head>
<meta property="og:title" content="CRS326-24S+2Q+RM | MikroTik" />
<meta property="og:description" content="One of our faster switches for the most demanding setups." />
</head><body></body></html>`;

describe("parseProductText URL model extraction", () => {
  afterEach(() => {
    undiciFetchMock.mockReset();
    vi.restoreAllMocks();
  });

  it("keeps '+' in MikroTik part numbers instead of truncating at the first segment", async () => {
    undiciFetchMock.mockResolvedValue(htmlResponse(MIKROTIK_HTML));
    const llm = vi.fn().mockResolvedValue({ choices: [] });

    const result = await parseProductText(
      "https://mikrotik.com/product/crs326_24s_2q_rm",
      llm,
    );

    expect(result).not.toBeNull();
    expect(result?.modelNumber).toBe("CRS326-24S+2Q+RM");
    // The deterministic URL path is free, so the billable LLM must not run.
    expect(llm).not.toHaveBeenCalled();
  });

  it("still extracts a plain alphanumeric model from the title", async () => {
    undiciFetchMock.mockResolvedValue(
      htmlResponse(
        `<!doctype html><html><head><title>RB5009UG+S+IN RouterBoard</title></head><body>${"x".repeat(250)}</body></html>`,
      ),
    );
    const llm = vi.fn().mockResolvedValue({ choices: [] });

    const result = await parseProductText("https://example.com/p/rb5009", llm);

    expect(result?.modelNumber).toBe("RB5009UG+S+IN");
  });
});
