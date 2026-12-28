import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { spawn } from "node:child_process";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

type Handler = (request: IncomingMessage, response: ServerResponse) => void;
type TestServer = { base: string; close: () => Promise<void> };

function json(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

function html(response: ServerResponse, status: number, body: string): void {
  response.writeHead(status, { "content-type": "text/html; charset=utf-8" });
  response.end(body);
}

function start(handler: Handler): Promise<TestServer> {
  return new Promise((resolve, reject) => {
    const server = createServer(handler);
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address() as AddressInfo;
      resolve({
        base: `http://127.0.0.1:${address.port}`,
        close: () =>
          new Promise((done) => {
            server.close(() => done());
            server.closeAllConnections();
          }),
      });
    });
  });
}

function run(
  base: string,
  ...extra: string[]
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ["scripts/smoke-prod.mjs", "--base", base, ...extra],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

function deployment(
  warm: boolean | null,
  fail = false,
  lastFinishedAt: number | null = Date.now(),
  nearExpiry?: { degraded: boolean; consecutiveFailedTicks: number; successRate: number },
): Handler {
  return (request, response) => {
    const url = request.url ?? "";
    if (fail) return json(response, 500, { ok: false });
    if (url === "/api/healthz") {
      return json(response, 200, { ok: true, db: "ok" });
    }
    if (url === "/api/status") {
      return json(response, 200, {
        ok: true,
        db: "ok",
        node: "v22.22.2",
        warmer: { lastOk: warm, lastFinishedAt: warm === null ? null : lastFinishedAt, nearExpiry },
      });
    }
    if (url === "/api/trpc/fx.get") {
      return json(response, 200, {
        result: { data: { json: { rates: { USD: 1 } } } },
      });
    }
    if (url === "/") {
      return html(
        response,
        200,
        '<!doctype html><html><head><title>OmniShop</title></head><body><div id="root"></div></body></html>',
      );
    }
    if (url === "/api/client-errors") {
      return json(response, 400, { error: "invalid" });
    }
    if (url.startsWith("/api/thumb/")) {
      return json(response, 400, { error: "invalid" });
    }
    return json(response, 404, { error: "not found" });
  };
}

let healthyServer: TestServer;
let coldServer: TestServer;
let failingServer: TestServer;

beforeAll(async () => {
  healthyServer = await start(deployment(true));
  coldServer = await start(deployment(null));
  failingServer = await start(deployment(null, true));
});

afterAll(async () => {
  await Promise.all([
    healthyServer?.close(),
    coldServer?.close(),
    failingServer?.close(),
  ]);
});

describe("production smoke", () => {
  it("warns separately when near-expiry refreshes consistently fail", async () => {
    const server = await start(deployment(true, false, Date.now(), {
      degraded: true,
      consecutiveFailedTicks: 3,
      successRate: 0,
    }));
    try {
      const result = await run(server.base);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain("WARN status near-expiry");
      expect(result.stdout).toContain("3 consecutive");
      expect(result.stdout).toContain("warmer ok");
    } finally {
      await server.close();
    }
  });

  it.each([
    [Date.now() - 16 * 60_000, "stale"],
    [null, "invalid lastFinishedAt"],
    [Date.now() + 60 * 60_000, "invalid lastFinishedAt"],
  ] as const)("rejects a successful tick with timestamp %s", async (timestamp, reason) => {
    const server = await start(deployment(true, false, timestamp));
    try {
      const result = await run(server.base, "--strict");
      expect(result.status).toBe(1);
      expect(result.stdout).toContain(reason);
    } finally {
      await server.close();
    }
  });

  it("passes against a healthy deployment", async () => {
    const result = await run(healthyServer.base);
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain("PASS healthz");
    expect(result.stdout).toContain("PASS trpc + superjson");
    expect(result.stdout).toContain("PASS · ");
  });

  it("warns on a cold warmer and fails only in strict mode", async () => {
    const cold = await run(coldServer.base);
    expect(cold.status, cold.stdout + cold.stderr).toBe(0);
    expect(cold.stdout).toContain("WARN status warmer");

    const strict = await run(coldServer.base, "--strict");
    expect(strict.status).toBe(1);
    expect(strict.stdout).toContain("FAIL status");
    expect(strict.stdout).toContain("warmer has not completed a tick");
  });

  it("fails when the deployment is unhealthy", async () => {
    const result = await run(failingServer.base);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("FAIL healthz");
    expect(result.stdout).toContain("FAIL · ");
  });

  it("emits machine-readable JSON", async () => {
    const result = await run(healthyServer.base, "--json");
    expect(result.status).toBe(0);
    const parsed = JSON.parse(result.stdout);
    expect(parsed.ok).toBe(true);
    expect(parsed.checks.length).toBeGreaterThanOrEqual(6);
  });
});
