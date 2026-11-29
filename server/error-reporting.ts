/**
 * Minimal error reporting for the API process.
 *
 * Deliberately dependency-free: it posts to a Sentry-compatible ingest URL only
 * when `ERROR_REPORTING_DSN` is configured, and is a no-op otherwise. That keeps
 * the shipped bundle free of a vendor SDK, makes local/test runs silent, and
 * means an unconfigured deployment behaves exactly as before.
 *
 * DSN shape (standard): https://<publicKey>@<host>/<projectId>
 * The ingest endpoint is POST <origin>/api/<projectId>/store/ with an
 * `X-Sentry-Auth` header, which is what the Sentry SDKs send.
 */

export interface ErrorContext {
  /** Where the error happened, e.g. "warmer" or "unhandledRejection". */
  source: string;
  /** Extra scalars to attach — never include user data, tokens, or payloads. */
  tags?: Record<string, string | number | boolean>;
}

interface ParsedDsn {
  endpoint: string;
  auth: string;
}

const MAX_MESSAGE = 500;
const MAX_STACK = 8_000;
const MAX_REPORTS_PER_MINUTE = 20;

let parsed: ParsedDsn | null | undefined;
let sent = 0;
let windowStart = 0;

export function parseDsn(dsn: string | undefined): ParsedDsn | null {
  if (!dsn) return null;
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/^\/+/, "");
    if (!url.username || !projectId) return null;
    return {
      endpoint: `${url.protocol}//${url.host}/api/${projectId}/store/`,
      auth: `Sentry sentry_version=7, sentry_client=omnishop-api/1.0, sentry_key=${url.username}`,
    };
  } catch {
    return null;
  }
}

function config(): ParsedDsn | null {
  if (parsed === undefined) {
    parsed = parseDsn(process.env.ERROR_REPORTING_DSN);
    if (process.env.ERROR_REPORTING_DSN && !parsed) {
      console.warn(
        "[errors] ERROR_REPORTING_DSN is set but could not be parsed; error reporting is off",
      );
    }
  }
  return parsed;
}

/** True when error reporting is configured (used by /api/status). */
export function isErrorReportingEnabled(): boolean {
  return config() !== null;
}

function rateLimited(now: number): boolean {
  if (now - windowStart > 60_000) {
    windowStart = now;
    sent = 0;
  }
  if (sent >= MAX_REPORTS_PER_MINUTE) return true;
  sent += 1;
  return false;
}

/**
 * Report an error. Never throws and never awaits: a slow or failing ingest must
 * not affect request handling or process shutdown.
 */
export function reportError(error: unknown, context: ErrorContext): void {
  const dsn = config();
  if (!dsn) return;

  const err = error instanceof Error ? error : new Error(String(error));
  const now = Date.now();
  if (rateLimited(now)) return;

  const payload = {
    timestamp: new Date(now).toISOString(),
    platform: "node",
    level: "error",
    logger: "omnishop-api",
    release: process.env.RELEASE_VERSION ?? undefined,
    environment: process.env.NODE_ENV ?? "development",
    message: { formatted: `${context.source}: ${err.message}`.slice(0, MAX_MESSAGE) },
    exception: {
      values: [
        {
          type: err.name || "Error",
          value: err.message.slice(0, MAX_MESSAGE),
          stacktrace: err.stack
            ? { frames: [{ filename: err.stack.slice(0, MAX_STACK) }] }
            : undefined,
        },
      ],
    },
    tags: { source: context.source, ...(context.tags ?? {}) },
  };

  try {
    void fetch(dsn.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-sentry-auth": dsn.auth,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5_000),
    }).catch(() => {
      // Ingest is best-effort; the console log already happened at the call site.
    });
  } catch {
    // A malformed payload must never break the caller.
  }
}

export function clearErrorReporterForTests(): void {
  parsed = undefined;
  sent = 0;
  windowStart = 0;
}
