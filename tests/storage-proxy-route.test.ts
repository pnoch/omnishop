import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";

vi.mock("../server/_core/env", () => ({
  ENV: { forgeApiUrl: "https://forge.example", forgeApiKey: "test-key" },
}));

import { registerStorageProxy } from "../server/_core/storageProxy";

const realFetch = globalThis.fetch;
let server: Server | null = null;

afterEach(() => {
  server?.close();
  server = null;
  vi.unstubAllGlobals();
});

async function serve() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("http://127.0.0.1")) return realFetch(input, init);
    return new Response(JSON.stringify({ url: "https://signed.example/object" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  const app = express();
  registerStorageProxy(app);
  server = app.listen(0);
  await new Promise<void>((resolve) => server!.once("listening", resolve));
  const port = (server.address() as { port: number }).port;
  return { fetchMock, base: `http://127.0.0.1:${port}` };
}

describe("storage proxy route (Express 5 wildcard)", () => {
  it("forwards the full decoded key to the presign endpoint", async () => {
    const { fetchMock, base } = await serve();
    const res = await fetch(`${base}/storage/avatars/u1/photo.png`, {
      redirect: "manual",
    });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://signed.example/object");

    const forgeCall = fetchMock.mock.calls.find(([input]) =>
      String(input).startsWith("https://forge.example"),
    );
    expect(forgeCall).toBeDefined();
    const forgeUrl = new URL(String(forgeCall![0]));
    expect(forgeUrl.pathname).toBe("/v1/storage/presign/get");
    expect(forgeUrl.searchParams.get("path")).toBe("avatars/u1/photo.png");
  });

  it("rejects an invalid key without calling the presign endpoint", async () => {
    const { fetchMock, base } = await serve();
    const res = await fetch(`${base}/storage/bad%00key`);
    expect(res.status).toBe(400);
    expect(res.text()).resolves.toBe("Invalid storage key");
    expect(
      fetchMock.mock.calls.some(([input]) =>
        String(input).startsWith("https://forge.example"),
      ),
    ).toBe(false);
  });
});
