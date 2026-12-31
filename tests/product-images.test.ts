import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

vi.mock("../server/_core/imageGeneration", () => ({
  generateImage: vi.fn(),
}));

vi.mock("../server/db", () => ({
  getDb: vi.fn(),
}));

vi.mock("../server/fetch-timeout", () => ({
  fetchWithTimeout: vi.fn(),
}));

import { generateImage } from "../server/_core/imageGeneration";
import { getDb } from "../server/db";
import { fetchWithTimeout } from "../server/fetch-timeout";
import {
  getProductImage,
  listProductsMissingImage,
  clearImagesForTests,
  extractProductImageUrl,
  isAllowedImageSource,
} from "../server/product-images";

const mockedGenerateImage = vi.mocked(generateImage);
const mockedGetDb = vi.mocked(getDb);
const mockedFetch = vi.mocked(fetchWithTimeout);

describe("getProductImage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await clearImagesForTests();
    mockedGenerateImage.mockResolvedValue({
      url: "https://img.example.com/crs804.png",
    });
  });

  it("generates and caches an image on first call", async () => {
    const result = await getProductImage("mikrotik-crs804-4ddq-hrm");
    expect(result).toEqual({ imageUrl: "https://img.example.com/crs804.png" });
    expect(mockedGenerateImage).toHaveBeenCalledTimes(1);
  });

  it("returns the cached image on a second call without regenerating", async () => {
    await getProductImage("mikrotik-crs804-4ddq-hrm");
    const second = await getProductImage("mikrotik-crs804-4ddq-hrm");
    expect(second).toEqual({ imageUrl: "https://img.example.com/crs804.png" });
    expect(mockedGenerateImage).toHaveBeenCalledTimes(1);
  });

  it("deduplicates concurrent requests for the same product", async () => {
    const [first, second] = await Promise.all([
      getProductImage("mikrotik-crs804-4ddq-hrm"),
      getProductImage("mikrotik-crs804-4ddq-hrm"),
    ]);
    expect(first).toEqual({ imageUrl: "https://img.example.com/crs804.png" });
    expect(second).toEqual({ imageUrl: "https://img.example.com/crs804.png" });
    expect(mockedGenerateImage).toHaveBeenCalledTimes(1);
  });

  it("returns a content-addressed thumbnail URL instead of base64 bytes", async () => {
    const result = await getProductImage(
      "mikrotik-crs804-4ddq-hrm",
      undefined,
      96,
    );
    expect(result?.imageUrl).toBe("https://img.example.com/crs804.png");
    expect(result?.thumbnailUrl).toMatch(
      /^\/api\/thumb\/mikrotik-crs804-4ddq-hrm\/96\.webp\?v=[a-f0-9]{16}$/,
    );
    expect(result?.thumbnailUrl).not.toContain("data:");
  });

  it("snaps thumbnail widths to the stored set", async () => {
    const result = await getProductImage(
      "mikrotik-crs804-4ddq-hrm",
      undefined,
      100,
    );
    expect(result?.thumbnailUrl).toMatch(/\/128\.webp\?v=/);
  });

  it("keeps generated /storage images as a relative URL", async () => {
    mockedGenerateImage.mockResolvedValue({
      url: "/storage/generated/product.png",
    });
    const result = await getProductImage(
      "mikrotik-crs804-4ddq-hrm",
      undefined,
      96,
    );
    // Before the thumbnail pipeline this relative URL was rejected by the
    // absolute-URL SSRF check, so generated images never reached the client.
    expect(result?.imageUrl).toBe("/storage/generated/product.png");
  });

  it("returns null when the product is not in the catalog", async () => {
    const result = await getProductImage("unknown-product");
    expect(result).toBeNull();
    expect(mockedGenerateImage).not.toHaveBeenCalled();
  });

  it("returns null when generation fails", async () => {
    mockedGenerateImage.mockRejectedValue(new Error("gen failed"));
    const result = await getProductImage("mikrotik-crs804-4ddq-hrm");
    expect(result).toBeNull();
  });
});

describe("real product images from distributor pages", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await clearImagesForTests();
    mockedGenerateImage.mockResolvedValue({
      url: "https://img.example.com/generated.png",
    });
  });

  it("extracts and resolves og:image URLs", () => {
    const html = [
      '<html><head>',
      '<meta property="og:image" content="/media/crs804.png">',
      "</head></html>",
    ].join("");
    expect(
      extractProductImageUrl(html, "https://server2u.com/shop/crs804"),
    ).toBe("https://server2u.com/media/crs804.png");
  });

  it("rejects site logos and placeholders", () => {
    const html =
      '<meta property="og:image" content="/media/logo/Header-Logo.png">';
    expect(
      extractProductImageUrl(html, "https://server2u.com/shop/crs804"),
    ).toBeNull();
  });

  // A compromised distributor page could advertise an internal URL as its
  // social image. The page is trusted; its og:image target is not.
  it("rejects og:image URLs that resolve to private hosts", () => {
    const html = (url: string) =>
      `<meta property="og:image" content="${url}">`;
    expect(
      extractProductImageUrl(
        html("http://127.0.0.1:3000/admin.png"),
        "https://server2u.com/shop/crs804",
      ),
    ).toBeNull();
    expect(
      extractProductImageUrl(
        html("http://169.254.169.254/latest/meta-data/secret.png"),
        "https://server2u.com/shop/crs804",
      ),
    ).toBeNull();
  });

  it("only accepts distributor hosts and retailer product pages", () => {
    expect(isAllowedImageSource("https://server2u.com/shop/crs804")).toBe(true);
    expect(isAllowedImageSource("https://evil.example/crs804")).toBe(false);
    expect(
      isAllowedImageSource("https://www.keychron.com/products/keychron-k8"),
    ).toBe(true);
    expect(
      isAllowedImageSource("https://www.keychron.com/collections/all"),
    ).toBe(false);
    expect(
      isAllowedImageSource(
        "https://www.keychron.com/products/keychron-k8?variant=40435990495321",
      ),
    ).toBe(true);
    expect(
      isAllowedImageSource(
        "https://www.keychron.com/products/keychron-k8?variant=abc",
      ),
    ).toBe(false);
    expect(
      isAllowedImageSource(
        "https://www.keychron.com/products/keychron-k8?foo=40435990495321",
      ),
    ).toBe(false);
  });
  it("resolves and caches a retail product photo from its store page", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      headers: { get: () => "text/html; charset=utf-8" },
      text: async () =>
        '<title>Keychron K8</title><meta property="og:image" content="https://cdn.shopify.com/s/files/k8.jpg">',
      url: "https://www.keychron.com/products/keychron-k8",
    } as never);
    const result = await getProductImage(
      "retail-keychron-wireless-keyboard-4669741170777",
      ["https://www.keychron.com/products/keychron-k8"],
    );
    expect(result).toEqual({
      imageUrl: "https://cdn.shopify.com/s/files/k8.jpg",
    });
    expect(mockedGenerateImage).not.toHaveBeenCalled();
  });

  it("resolves a variant product photo from its canonical variant page without generation", async () => {
    const source =
      "https://www.keychron.com/products/keychron-k8?variant=40435990495321";
    mockedFetch.mockResolvedValue({
      ok: true,
      headers: { get: () => "text/html; charset=utf-8" },
      text: async () =>
        '<title>Keychron K8</title><meta property="og:image" content="https://cdn.shopify.com/s/files/k8.jpg">',
      url: source,
    } as never);
    const result = await getProductImage(
      "retail-keychron-wireless-keyboard-4669741170777-v40435990495321",
      [source],
    );
    expect(result).toEqual({
      imageUrl: "https://cdn.shopify.com/s/files/k8.jpg",
    });
    expect(mockedFetch).toHaveBeenCalledWith(
      source,
      expect.objectContaining({ redirect: "follow" }),
      15_000,
    );
    expect(mockedGenerateImage).not.toHaveBeenCalled();
  });

  it("uses a real page image before generated images", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      headers: { get: () => "text/html; charset=utf-8" },
      text: async () =>
        '<title>MikroTik CRS804-4DDQ-hRM</title><meta property="og:image" content="/media/crs804.png">',
      url: "https://server2u.com/shop/crs804",
    } as never);

    const result = await getProductImage("mikrotik-crs804-4ddq-hrm", [
      "https://server2u.com/shop/crs804",
    ]);

    expect(result).toEqual({
      imageUrl: "https://server2u.com/media/crs804.png",
    });
    expect(mockedGenerateImage).not.toHaveBeenCalled();
  });

  it("uses a trusted manufacturer page without client sources", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      headers: { get: () => "text/html; charset=utf-8" },
      text: async () =>
        '<meta property="og:image" content="https://cdn.mikrotik.com/web-assets/rb_images/1831_tm.webp">',
      url: "https://mikrotik.com/product/crs326_24s_2q_rm",
    } as never);

    const result = await getProductImage("mikrotik-crs326-24s");

    expect(result).toEqual({
      imageUrl: "https://cdn.mikrotik.com/web-assets/rb_images/1831_tm.webp",
    });
    expect(mockedGenerateImage).not.toHaveBeenCalled();
  });

  it("rejects a page about a different product", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      headers: { get: () => "text/html; charset=utf-8" },
      text: async () =>
        '<title>Ubiquiti UniFi Access Intercom Viewer</title><meta property="og:image" content="/media/wrong.png">',
      url: "https://linitx.com/product/wrong",
    } as never);

    const result = await getProductImage("mikrotik-crs804-4ddq-hrm", [
      "https://linitx.com/product/wrong",
    ]);

    expect(result).toEqual({
      imageUrl: "https://img.example.com/generated.png",
    });
    expect(mockedGenerateImage).toHaveBeenCalled();
  });

  it("does not fetch non-distributor pages", async () => {
    const result = await getProductImage("mikrotik-crs804-4ddq-hrm", [
      "https://evil.example/crs804",
    ]);

    expect(mockedFetch).not.toHaveBeenCalled();
    expect(result).toEqual({
      imageUrl: "https://img.example.com/generated.png",
    });
  });
});

describe("listProductsMissingImage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await clearImagesForTests();
  });

  it("returns all catalog products when none have images", async () => {
    const missing = await listProductsMissingImage();
    expect(missing.length).toBeGreaterThan(0);
    expect(missing).toContain("mikrotik-crs804-4ddq-hrm");
  });

  it("excludes products that already have an image", async () => {
    mockedGenerateImage.mockResolvedValue({
      url: "https://img.example.com/x.png",
    });
    await getProductImage("mikrotik-crs804-4ddq-hrm");
    const missing = await listProductsMissingImage();
    expect(missing).not.toContain("mikrotik-crs804-4ddq-hrm");
  });
});

describe("getProductImage DB resilience", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await clearImagesForTests();
    mockedGenerateImage.mockResolvedValue({
      url: "https://img.example.com/crs804.png",
    });
    mockedGetDb.mockResolvedValue(null as never);
  });

  afterEach(() => {
    mockedGetDb.mockReset();
  });

  it("falls back to the memory cache when a DB read fails", async () => {
    const first = await getProductImage("mikrotik-crs804-4ddq-hrm");
    expect(first).toEqual({ imageUrl: "https://img.example.com/crs804.png" });
    mockedGetDb.mockResolvedValue({
      select: () => {
        throw new Error("db down");
      },
    } as never);
    const second = await getProductImage("mikrotik-crs804-4ddq-hrm");
    expect(second).toEqual(first);
  });

  it("keeps a freshly generated image when the DB write fails", async () => {
    mockedGetDb.mockResolvedValue({
      select: () => ({
        from: () => ({ where: () => ({ limit: async () => [] }) }),
      }),
      insert: () => ({
        values: () => ({
          onDuplicateKeyUpdate: async () => {
            throw new Error("db down");
          },
        }),
      }),
    } as never);
    const result = await getProductImage("mikrotik-crs804-4ddq-hrm");
    expect(result).toEqual({ imageUrl: "https://img.example.com/crs804.png" });
  });
});
