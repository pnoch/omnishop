import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import {
  createClientErrorHandler,
  parseClientErrorReport,
  sanitizeRoutePath,
} from "../server/client-errors-route";

let server: Server | null = null;

async function withServer(
  handler: ReturnType<typeof createClientErrorHandler>,
  run: (base: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(express.json());
  app.post("/api/client-errors", handler);
  server = app.listen(0);
  await new Promise<void>((resolve) => server!.once("listening", resolve));
  const address = server.address();
  if (typeof address !== "object" || !address) throw new Error("no port");
  await run(`http://127.0.0.1:${address.port}`);
}

afterEach(() => {
  server?.close();
  server = null;
});

describe("sanitizeRoutePath", () => {
  it("drops query strings and fragments so share tokens never leave the device", () => {
    expect(sanitizeRoutePath("/w/secret-token-abc?utm=1#x")).toBe("/w/:id");
    expect(sanitizeRoutePath("/compare/abc")).toBe("/compare/abc");
  });

  it("collapses long ids to a placeholder", () => {
    expect(sanitizeRoutePath("/product/mikrotik-crs326-24s")).toBe(
      "/product/:id",
    );
  });

  it("returns undefined for empty input", () => {
    expect(sanitizeRoutePath(undefined)).toBeUndefined();
    expect(sanitizeRoutePath("")).toBeUndefined();
    expect(sanitizeRoutePath("///")).toBeUndefined();
  });
});

describe("parseClientErrorReport", () => {
  it("accepts a minimal report and defaults the source", () => {
    expect(parseClientErrorReport({ message: "boom" })).toEqual({
      message: "boom",
      stack: undefined,
      route: undefined,
      source: "route",
      platform: undefined,
      release: undefined,
    });
  });

  it("keeps the app source and truncates oversized fields", () => {
    const parsed = parseClientErrorReport({
      message: "x".repeat(900),
      stack: "y".repeat(20_000),
      source: "app",
      platform: "ios",
    });
    expect(parsed?.message).toHaveLength(500);
    expect(parsed?.stack).toHaveLength(8_000);
    expect(parsed?.source).toBe("app");
    expect(parsed?.platform).toBe("ios");
  });

  it("rejects a body without a message", () => {
    expect(parseClientErrorReport({})).toBeNull();
    expect(parseClientErrorReport(null)).toBeNull();
    expect(parseClientErrorReport("nope")).toBeNull();
    expect(parseClientErrorReport({ message: "   " })).toBeNull();
  });
});

describe("client error route", () => {
  it("forwards a report and answers 204 with no body", async () => {
    const report = vi.fn();
    await withServer(
      createClientErrorHandler({ allow: () => true, report }),
      async (base) => {
        const res = await fetch(`${base}/api/client-errors`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            message: "Cannot read property x of undefined",
            stack: "Error: at Screen (app.tsx:1:1)",
            route: "/stats",
            source: "route",
            platform: "web",
          }),
        });
        expect(res.status).toBe(204);
        expect(await res.text()).toBe("");
        expect(report).toHaveBeenCalledTimes(1);
        const [error, context] = report.mock.calls[0]!;
        expect((error as Error).message).toContain("Cannot read property");
        expect(context).toMatchObject({
          source: "client.route",
          tags: { route: "/stats", platform: "web" },
        });
      },
    );
  });

  it("rejects a malformed body without reporting it", async () => {
    const report = vi.fn();
    await withServer(
      createClientErrorHandler({ allow: () => true, report }),
      async (base) => {
        const res = await fetch(`${base}/api/client-errors`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ nope: true }),
        });
        expect(res.status).toBe(400);
        expect(report).not.toHaveBeenCalled();
      },
    );
  });

  it("rejects an oversized declared body before parsing", () => {
    const report = vi.fn();
    const handler = createClientErrorHandler({ allow: () => true, report });
    const status = vi.fn();
    const json = vi.fn();
    const res = {
      status: (code: number) => {
        status(code);
        return res;
      },
      json: (body: unknown) => {
        json(body);
        return res;
      },
      set: () => res,
    };
    handler(
      {
        headers: { "content-length": String(20 * 1024) },
        body: { message: "boom" },
        socket: { remoteAddress: "127.0.0.1" },
        ip: "127.0.0.1",
      } as never,
      res as never,
    );
    expect(status).toHaveBeenCalledWith(413);
    expect(report).not.toHaveBeenCalled();
  });
});
