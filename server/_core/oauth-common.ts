import type { Request } from "express";
import { checkRateLimitByKey } from "../rate-limit";
import { HttpError } from "../../shared/_core/errors.js";

// Only messages the auth layer deliberately raises (HttpError, e.g. "Invalid
// email or password") are safe to return. Anything else — a DB driver error, a
// bcrypt failure — is logged server-side and replaced with a generic message so
// internals never reach the client.
export function safeAuthErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof HttpError && error.message) return error.message;
  return fallback;
}

const AUTH_RATE_LIMIT = 10;
const AUTH_RATE_WINDOW = 60_000;

export function checkAuthRateLimit(key: string): boolean {
  // Key is usually the client IP; pass a scoped key (e.g. `forgot:<email>`)
  // for per-target buckets. An attacker rotating source addresses still hits
  // the per-target budget.
  //
  // Delegates to the shared limiter so the bucket map is capped (MAX_BUCKETS +
  // LRU). The previous local map was unbounded under a burst of unique keys
  // (an attacker-supplied email on /forgot) and its prune scanned the whole map
  // per request once it grew, amplifying the attack.
  try {
    checkRateLimitByKey(`auth:${key}`, AUTH_RATE_LIMIT, AUTH_RATE_WINDOW);
    return true;
  } catch {
    return false;
  }
}

export function getClientIp(req: Request): string {
  // Express resolves `req.ip` from the socket address, and — only when
  // `trust proxy` is configured — from X-Forwarded-For, taking the address
  // added by the trusted hop. Reading the raw leftmost XFF entry here would
  // let a client spoof its own key and bypass every auth rate limit.
  return req.ip ?? "unknown";
}

export function buildUserResponse(user: {
  id?: number | null;
  openId?: string | null;
  name?: string | null;
  email?: string | null;
  loginMethod?: string | null;
  lastSignedIn?: Date | null;
  emailVerified?: number | boolean | null;
}) {
  return {
    id: user?.id ?? null,
    openId: user?.openId ?? null,
    name: user?.name ?? null,
    email: user?.email ?? null,
    loginMethod: user?.loginMethod ?? null,
    lastSignedIn: (user?.lastSignedIn ?? new Date()).toISOString(),
    emailVerified: Boolean((user as { emailVerified?: unknown })?.emailVerified),
  };
}
