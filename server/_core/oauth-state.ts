import {
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "crypto";

// ─── Signed OAuth state ─────────────────────────────────────────────────────
// The client must never accept a raw session token from a URL (login CSRF /
// session fixation). The server signs the OAuth `state` envelope, binds the
// browser to its nonce, and burns the nonce on first verification.

export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
export const OAUTH_STATE_COOKIE = "omnishop_oauth_state";

export interface OAuthStatePayload {
  redirectUri: string;
  deviceId?: string;
  provider: string;
}

const usedStateNonces = new Map<string, number>();

// Computed exactly once: a per-call secret could never verify its own
// signature. Ephemeral per process, so local dev keeps working, but the key is
// never the publicly-known constant, so nobody can forge a state or session
// token against an instance started without JWT_SECRET.
const STATE_SECRET = (() => {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production")
    throw new Error("JWT_SECRET must be set in production");
  return randomBytes(32).toString("hex");
})();

function stateSecret(): string {
  return STATE_SECRET;
}

/**
 * Reads the nonce out of a signed state *without* verifying it. `/start` needs
 * the value to bind the browser; the callback verifies the signature (and burns
 * the nonce) before trusting anything in it.
 */
export function oauthStateNonce(state: string): string | null {
  try {
    const encoded = state.split(".")[0];
    if (!encoded) return null;
    const body = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as { nonce?: unknown };
    return typeof body.nonce === "string" ? body.nonce : null;
  } catch {
    return null;
  }
}

export function constantTimeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length === 0 || ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function pruneExpiring<K>(map: Map<K, number>, now: number) {
  for (const [key, exp] of map) {
    if (exp <= now) map.delete(key);
  }
  if (map.size > 1000) {
    const oldest = [...map.entries()].sort((a, b) => a[1] - b[1])[0];
    if (oldest) map.delete(oldest[0]);
  }
}

export function signOAuthState(
  payload: OAuthStatePayload,
  ttlMs: number = OAUTH_STATE_TTL_MS,
): string {
  const body = {
    ...payload,
    nonce: randomUUID(),
    exp: Date.now() + ttlMs,
  };
  const encoded =
    typeof Buffer !== "undefined"
      ? Buffer.from(JSON.stringify(body), "utf8").toString("base64url")
      : btoa(JSON.stringify(body));
  const sig = createHmac("sha256", stateSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyOAuthState(
  state: string,
): (OAuthStatePayload & { nonce: string }) | null {
  try {
    const [encoded, sig] = state.split(".");
    if (!encoded || !sig) return null;
    const expected = createHmac("sha256", stateSecret())
      .update(encoded)
      .digest("base64url");
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length) return null;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
    if (diff !== 0) return null;
    const body = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as OAuthStatePayload & { nonce?: string; exp?: number };
    if (!body.nonce || typeof body.exp !== "number" || body.exp <= Date.now()) {
      return null;
    }
    if (
      typeof body.redirectUri !== "string" ||
      typeof body.provider !== "string"
    ) {
      return null;
    }
    pruneExpiring(usedStateNonces, Date.now());
    if (usedStateNonces.has(body.nonce)) return null;
    usedStateNonces.set(body.nonce, body.exp);
    return {
      redirectUri: body.redirectUri,
      deviceId: body.deviceId,
      provider: body.provider,
      nonce: body.nonce,
    };
  } catch {
    return null;
  }
}
