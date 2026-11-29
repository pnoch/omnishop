import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { createThumbnailHandler } from "../server/thumbnail-route";
import { imageSourceHash, thumbnailPath } from "../server/image-thumbnail";

// Express 5 types params as `string | string[]`. These cases prove a repeated or
// malformed param is rejected instead of reaching the id/width parsers.
const IMAGE_URL = "https://cdn.example.com/product.png";
const HASH = imageSourceHash(IMAGE_URL);
const BYTES = Buffer.from("bytes");

let server: Server | null = null;

afterEach(() => {
  server?.close();
  server = null;
});

function handler() {
  return createThumbnailHandler({
    readImageUrl: vi.fn(async () => IMAGE_URL),
    readThumbnail: vi.fn(async () => ({
      bytes: BYTES,
      contentType: "image/webp",
      at: Date.now(),
    })),
    renderThumbnail: vi.fn(async () => null),
    allow: () => true,
  });
}

describe("thumbnail route parameter hardening", () => {
  it("serves a normal request", async () => {
    const app = express();
    app.get("/api/thumb/:productId/:file", handler());
    server = app.listen(0);
    await new Promise<void>((r) => server!.once("listening", r));
    const port = (server.address() as { port: number }).port;
    const res = await fetch(
      `http://127.0.0.1:${port}${thumbnailPath("mikrotik-crs326-24s", 96, HASH)}`,
    );
    expect(res.status).toBe(200);
  });

  it("rejects a doubled id segment instead of joining it", async () => {
    const app = express();
    app.get("/api/thumb/:productId/:file", handler());
    server = app.listen(0);
    await new Promise<void>((r) => server!.once("listening", r));
    const port = (server.address() as { port: number }).port;
    // `a/b` as one segment: express decodes it into a value containing "/".
    const res = await fetch(
      `http://127.0.0.1:${port}/api/thumb/a%2Fb/96.webp?v=${HASH}`,
    );
    expect(res.status).toBe(400);
  });
});
