import type { Express, Request, Response } from "express";
import { getClientIp, tryCheckRateLimitByKey } from "./rate-limit";
import { reportError } from "./error-reporting";

/**
 * `POST /api/client-errors` — the client half of error reporting.
 *
 * Boundary classes on mobile/web already show a fallback, but a crash in the
 * field left no trace anywhere: the only record was a console line on the
 * user's own device. Both boundaries now post here, and the server forwards the
 * report through the same DSN-gated reporter as its own crashes.
 *
 * Privacy: the body carries a message, a stack, and the route path only. No
 * query strings (share tokens live there), no user id, no headers, no storage.
 */

export interface ClientErrorReport {
  message: string;
  stack?: string;
  route?: string;
  source: "app" | "route";
  platform?: string;
  release?: string;
}

export type ClientErrorHandler = (
  req: Request,
  res: Response,
) => void;

const MAX_MESSAGE = 500;
const MAX_STACK = 8_000;
const MAX_BODY_BYTES = 16 * 1024;
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;

function str(value: unknown, limit: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, limit) : undefined;
}

/** Strip query/fragment: share tokens and filters are not diagnostics. */
export function sanitizeRoutePath(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const path = raw.split("?")[0]!.split("#")[0]!.replace(/\/+$/, "");
  if (!path) return undefined;
  // Collapse ids so `/product/abc123` groups with `/product/def456`.
  return path
    .split("/")
    .map((segment, index) =>
      index > 0 && /^[A-Za-z0-9_-]{8,}$/.test(segment) ? ":id" : segment,
    )
    .join("/");
}

export function parseClientErrorReport(
  body: unknown,
): ClientErrorReport | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const raw = body as Record<string, unknown>;
  const message = str(raw.message, MAX_MESSAGE);
  if (!message) return null;
  const source = raw.source === "app" ? "app" : "route";
  return {
    message,
    stack: str(raw.stack, MAX_STACK),
    route: sanitizeRoutePath(str(raw.route, 300)),
    source,
    platform: str(raw.platform, 40),
    release: str(raw.release, 40),
  };
}

export function createClientErrorHandler(deps?: {
  allow: (key: string, limit: number, windowMs: number) => boolean;
  report: typeof reportError;
}): ClientErrorHandler {
  const allow = deps?.allow ?? tryCheckRateLimitByKey;
  const report = deps?.report ?? reportError;

  return (req, res) => {
    if (!allow(`client-errors:${getClientIp(req)}`, RATE_LIMIT, RATE_WINDOW_MS)) {
      res.set("Retry-After", "60");
      res.status(429).json({ ok: false });
      return;
    }
    const declared = Number(req.headers["content-length"] ?? "0");
    if (declared > MAX_BODY_BYTES) {
      res.status(413).json({ ok: false });
      return;
    }
    const parsed = parseClientErrorReport(req.body);
    if (!parsed) {
      res.status(400).json({ ok: false });
      return;
    }

    // Forward through the same reporter as server crashes; a client stack is
    // just as useful for triage as a server one.
    report(new Error(parsed.message), {
      source: `client.${parsed.source}`,
      tags: {
        ...(parsed.route ? { route: parsed.route } : {}),
        ...(parsed.platform ? { platform: parsed.platform } : {}),
        ...(parsed.release ? { release: parsed.release } : {}),
        ...(parsed.stack ? { stack: parsed.stack.slice(0, 1_000) } : {}),
      },
    });

    // 204: the client must not retry or show anything for a successful report.
    res.status(204).end();
  };
}

export function registerClientErrorRoute(app: Express): void {
  app.post("/api/client-errors", createClientErrorHandler());
}
