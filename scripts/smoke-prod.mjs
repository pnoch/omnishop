#!/usr/bin/env node
/**
 * Production smoke test: the checks to run after every deploy.
 *
 * Usage:
 *   pnpm smoke:prod
 *   pnpm smoke:prod -- --base=http://localhost:3000
 *   pnpm smoke:prod -- --strict   # fail while the warmer is still cold
 *   pnpm smoke:prod -- --json
 *
 * Covers the plain HTTP server, the database-backed status, the superjson tRPC
 * transformer and the Expo web shell. It does not write data: the client-error
 * probe sends an invalid body and expects a 400.
 */
const DEFAULT_BASE = "https://web.omnishop.siamcreations.app";
const args = process.argv.slice(2);

function argValue(name) {
  const prefix = `${name}=`;
  const hit = args.find((arg) => arg.startsWith(prefix));
  if (hit) return hit.slice(prefix.length);
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : null;
}

const base = (argValue("--base") ?? process.env.SMOKE_BASE_URL ?? DEFAULT_BASE).replace(
  /\/+$/,
  "",
);
const strict = args.includes("--strict");
const asJson = args.includes("--json");
const results = [];

function record(name, status, detail) {
  results.push({ name, status, detail });
  if (!asJson) {
    const label = status === "pass" ? "PASS" : status === "warn" ? "WARN" : "FAIL";
    console.log(`${label} ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function check(name, fn) {
  try {
    record(name, "pass", await fn());
  } catch (error) {
    record(name, "fail", error instanceof Error ? error.message : String(error));
  }
}

async function request(path, init) {
  return fetch(`${base}${path}`, {
    ...init,
    signal: AbortSignal.timeout(10_000),
  });
}

async function getJson(path, init) {
  const response = await request(path, init);
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    // The status check below reports the shape problem.
  }
  return { response, body };
}

async function main() {
  if (!asJson) console.log(`smoke: ${base}${strict ? " (strict)" : ""}`);

  await check("healthz", async () => {
    const { response, body } = await getJson("/api/healthz");
    if (response.status !== 200) throw new Error(`status ${response.status}`);
    if (body?.ok !== true) throw new Error(`ok=${body?.ok}`);
    if (body?.db !== "ok") throw new Error(`db=${body?.db}`);
    return "200 · db ok";
  });

  await check("status", async () => {
    const { response, body } = await getJson("/api/status");
    if (response.status !== 200) throw new Error(`status ${response.status}`);
    if (body?.db !== "ok") throw new Error(`db=${body?.db}`);
    const lastOk = body?.warmer?.lastOk;
    const nearExpiry = body?.warmer?.nearExpiry;
    if (nearExpiry?.degraded === true) {
      record(
        "status near-expiry",
        "warn",
        `all refreshes failed for ${nearExpiry.consecutiveFailedTicks} consecutive nonempty ticks`,
      );
    }
    if (lastOk === false) throw new Error("warmer lastOk=false");
    if (lastOk !== true) {
      if (strict) throw new Error("warmer has not completed a tick");
      record("status warmer", "warn", "cold (no completed tick yet)");
    } else {
      const finished = body.warmer.lastFinishedAt;
      if (!Number.isSafeInteger(finished) || finished <= 0 || finished > Date.now() + 60_000) {
        throw new Error("warmer invalid lastFinishedAt");
      }
      const age = Date.now() - finished;
      if (age > 15 * 60_000) {
        throw new Error(`warmer stale: last tick finished ${Math.floor(age / 60_000)} minutes ago`);
      }
    }
    return `db ok · node ${body?.node ?? "?"} · warmer ${lastOk === true ? "ok" : "cold"}`;
  });

  await check("trpc + superjson", async () => {
    const { response, body } = await getJson("/api/trpc/fx.get");
    if (response.status !== 200) throw new Error(`status ${response.status}`);
    const usd = body?.result?.data?.json?.rates?.USD;
    if (usd !== 1) throw new Error(`rates.USD=${usd}`);
    return "fx.get · USD=1";
  });

  await check("web shell", async () => {
    const response = await request("/");
    if (response.status !== 200) throw new Error(`status ${response.status}`);
    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("text/html")) throw new Error(`content-type ${type}`);
    const html = await response.text();
    if (!html.includes("<title>OmniShop</title>")) throw new Error("title missing");
    if (!html.includes('id="root"')) throw new Error("root element missing");
    return `${Math.round(html.length / 1024)} KB`;
  });

  await check("client-error intake", async () => {
    const response = await request("/api/client-errors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    if (response.status !== 400) throw new Error(`status ${response.status}`);
    return "400 on empty payload";
  });

  await check("thumbnail validation", async () => {
    const response = await request("/api/thumb/nope/96.webp");
    if (response.status !== 400) throw new Error(`status ${response.status}`);
    return "400 on invalid id";
  });

  const failures = results.filter((result) => result.status === "fail");
  if (asJson) {
    console.log(
      JSON.stringify(
        { base, ok: failures.length === 0, checks: results },
        null,
        2,
      ),
    );
  } else if (failures.length === 0) {
    console.log(`\nPASS · ${base} (${results.length} checks)`);
  } else {
    console.log(`\nFAIL · ${failures.length} of ${results.length} checks failed`);
  }
  process.exitCode = failures.length === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(`smoke: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
