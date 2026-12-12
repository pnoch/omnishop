import { COOKIE_NAME, SESSION_MS } from "../../shared/const.js";
import type { Express, Request, Response } from "express";
import { sdk } from "./sdk";
import { getSessionCookieOptions } from "./cookies";
import { randomUUID, createHash } from "crypto";
import bcrypt from "bcryptjs";
import * as db from "../db";
import { isDeviceRevoked, revokeAllDevicesForUser, unrevokeDevice } from "../devices";
import { sendEmail } from "../email";
import {
  buildUserResponse,
  checkAuthRateLimit,
  getClientIp,
  safeAuthErrorMessage,
} from "./oauth-common";
import { registerOAuthProviderRoutes } from "./oauth-provider-routes";

// The state and ticket implementation lives in ./oauth-state.ts and
// ./oauth-tickets.ts. Re-export the tested surface so existing imports keep
// working while the auth file shrinks.
export { oauthStateNonce, signOAuthState, verifyOAuthState } from "./oauth-state";

const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

function webBaseUrl(): string {
  return (
    process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/$/, "") ||
    process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ||
    ""
  );
}

async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  const base = webBaseUrl();
  const link = base ? `${base}/reset-password?token=${encodeURIComponent(token)}` : "";
  await sendEmail({
    to: email,
    subject: "Reset your OmniShop password",
    text:
      `We received a request to reset your password.\n\n` +
      (link
        ? `Reset it here (expires in 1 hour): ${link}\n\n`
        : `Open the app and use this reset token (expires in 1 hour): ${token}\n\n`) +
      `If you did not request this, you can ignore this email.`,
    html:
      `<p>We received a request to reset your password.</p>` +
      (link
        ? `<p><a href="${link}">Reset your password</a> (expires in 1 hour).</p>`
        : `<p>Use this reset token in the app (expires in 1 hour): <code>${token}</code></p>`) +
      `<p>If you did not request this, you can ignore this email.</p>`,
  });
}
function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

// Bounded here (not only on the request path) because the value is embedded in
// the session JWT claim, which every later request trusts as `ctx.deviceId` —
// an unbounded claim then overflows the varchar(128) device columns.
const MAX_DEVICE_ID_LENGTH = 128;

function deviceIdFromReq(req: Request): string | null {
  const raw = req.headers["x-device-id"];
  if (typeof raw !== "string" || !raw) return null;
  return raw.length > MAX_DEVICE_ID_LENGTH
    ? raw.slice(0, MAX_DEVICE_ID_LENGTH)
    : raw;
}

// Revoked devices must not reach account mutations even though they present
// a technically valid session (tRPC checks this in createContext; REST must
// check it here).
async function assertDeviceAllowed(
  res: Response,
  userId: number,
  deviceId: string | null,
  sessionDeviceId?: string | null,
): Promise<boolean> {
  // Prefer the device bound into the session token; the header is
  // client-controlled and a revoked client could simply omit or rotate it.
  // Fall back to the user's "*" revocation for a session with no device id.
  const effective = sessionDeviceId ?? deviceId ?? "*";
  if (await isDeviceRevoked(userId, effective)) {
    res.status(403).json({ error: "Device revoked" });
    return false;
  }
  return true;
}

export function registerOAuthRoutes(app: Express) {
  app.post("/api/auth/register", async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`register:${ip}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }
      const { email, password, name } = req.body;
      if (!email || !password) {
        res.status(400).json({ error: "email and password are required" });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: "password must be at least 6 characters" });
        return;
      }

      const result = await sdk.registerAccount({
        email,
        password,
        name,
        deviceId: deviceIdFromReq(req) ?? undefined,
      });
      if (!result.created) {
        // Best-effort notice so the real owner can react to a takeover attempt.
        // Fire-and-forget: it must not change the response or its timing.
        void sendEmail({
          to: result.email,
          subject: "Someone tried to create an account with your email",
          text: "If this was you, try signing in or resetting your password. Otherwise you can ignore this message.",
          html: "<p>If this was you, try signing in or resetting your password. Otherwise you can ignore this message.</p>",
        }).catch(() => {});
      }
      // No session on purpose (see sdk.registerAccount): a fresh vs existing
      // email must be indistinguishable, so the client signs in afterwards.
      res.json({ ok: true });
    } catch (error: any) {
      console.error("[Auth] Register failed:", error);
      res
        .status(400)
        .json({ error: safeAuthErrorMessage(error, "Registration failed") });
    }
  });

  app.post("/api/auth/login", async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`login:${ip}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }
      const { email, password } = req.body;
      if (!email || !password) {
        res.status(400).json({ error: "email and password are required" });
        return;
      }
      // Per-account bucket as well as per-IP: a distributed spray rotates IPs
      // and every source stays under the per-IP limit, so the account itself
      // must be throttled (forgot/change-password already do this).
      if (!checkAuthRateLimit(`login:acct:${String(email).trim().toLowerCase()}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }

      const result = await sdk.login({
        email,
        password,
        deviceId: deviceIdFromReq(req) ?? undefined,
      });
      // A fresh login from a previously signed-out device re-authorizes it.
      const loginDeviceId = deviceIdFromReq(req);
      if (loginDeviceId) {
        await unrevokeDevice(result.user.id, loginDeviceId);
      }
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, result.sessionToken, {
        ...cookieOptions,
        maxAge: SESSION_MS,
      });
      res.json({ user: buildUserResponse(result.user), sessionToken: result.sessionToken });
    } catch (error: any) {
      console.error("[Auth] Login failed:", error);
      res
        .status(401)
        .json({ error: safeAuthErrorMessage(error, "Login failed") });
    }
  });

  app.post("/api/auth/logout", (req: Request, res: Response) => {
    const cookieOptions = getSessionCookieOptions(req);
    res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
    res.json({ success: true });
  });

  app.get("/api/auth/me", async (req: Request, res: Response) => {
    try {
      const user = await sdk.authenticateRequest(req);
      // A revoked device must not keep refreshing its identity (the tRPC APIs
      // already reject it, so a 200 here left the client half signed in).
      if (
        !(await assertDeviceAllowed(
          res,
          user.id,
          deviceIdFromReq(req),
          user.sessionDeviceId,
        ))
      )
        return;
      res.json({ user: buildUserResponse(user) });
    } catch (error) {
      console.error("[Auth] /api/auth/me failed:", error);
      res.status(401).json({ error: "Not authenticated", user: null });
    }
  });

  registerOAuthProviderRoutes(app);

  app.post("/api/auth/forgot", async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`forgot:${ip}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }
      const { email } = req.body ?? {};
      if (!email || typeof email !== "string" || !email.trim()) {
        res.status(400).json({ error: "email is required" });
        return;
      }
      const normalized = String(email).trim().toLowerCase();
      // Per-target bucket in addition to the per-IP one above: rotating
      // source addresses must not allow bombing one victim's inbox.
      if (!checkAuthRateLimit(`forgot:${normalized}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }
      const user = await db.getUserByEmail(normalized);
      if (user?.id) {
        const token = randomUUID();
        const expiresAt = Date.now() + PASSWORD_RESET_TTL_MS;
        await db.createPasswordResetToken(user.id, hashToken(token), expiresAt);
        // Send the plaintext token only over email; the DB stores its hash.
        await sendPasswordResetEmail(normalized, token);
      }
      res.json({ success: true });
    } catch (e: unknown) {
      console.error("[Auth] forgot failed", e);
      res
        .status(400)
        .json({ error: safeAuthErrorMessage(e, "Request failed. Please try again.") });
    }
  });

  app.post("/api/auth/reset", async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`reset:${ip}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }
      const { token, newPassword } = req.body ?? {};
      if (!token || typeof token !== "string" || !token.trim()) {
        res.status(400).json({ error: "token is required" });
        return;
      }
      if (!newPassword || typeof newPassword !== "string" || newPassword.length < 6) {
        res.status(400).json({ error: "password must be at least 6 characters" });
        return;
      }
      const tokenHash = hashToken(token.trim());
      const hashFn = (bcrypt as unknown as { hash?: (p: string, r: number) => Promise<string>; default?: { hash: (p: string, r: number) => Promise<string> } }).hash
        ?? (bcrypt as unknown as { default?: { hash: (p: string, r: number) => Promise<string> } }).default?.hash;
      const hashed = hashFn ? await hashFn(newPassword, 10) : await (bcrypt as unknown as { hash: (p: string, r: number) => Promise<string> }).hash(newPassword, 10);
      // Consume + apply in one transaction: a failure after consumption would
      // otherwise burn the one-time token without changing the password.
      const resetUserId = await db.resetPasswordWithToken(tokenHash, hashed);
      if (!resetUserId) {
        res.status(400).json({ error: "Invalid or expired token" });
        return;
      }
      // A reset is the recovery path for a compromised account: sessions issued
      // before it stay cryptographically valid otherwise.
      await revokeAllDevicesForUser(resetUserId);
      res.json({ success: true });
    } catch (e: unknown) {
      console.error("[Auth] reset failed", e);
      res
        .status(400)
        .json({ error: safeAuthErrorMessage(e, "Password reset failed") });
    }
  });

  app.post("/api/auth/change-password", async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`change-password:${ip}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }
      const user = await sdk.authenticateRequest(req);
      if (
        !(await assertDeviceAllowed(
          res,
          user.id,
          deviceIdFromReq(req),
          user.sessionDeviceId,
        ))
      )
        return;
      // Per-account bucket: rotating source addresses must not allow
      // brute-forcing one account's current password.
      if (!checkAuthRateLimit(`changepw:${user.id}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }
      const { currentPassword, newPassword } = req.body ?? {};
      if (!currentPassword || typeof currentPassword !== "string" || !currentPassword.trim()) {
        res.status(400).json({ error: "currentPassword is required" });
        return;
      }
      if (!newPassword || typeof newPassword !== "string" || newPassword.length < 6) {
        res.status(400).json({ error: "password must be at least 6 characters" });
        return;
      }
      const full = await db.getUserById(user.id);
      if (!full || !full.passwordHash) {
        res.status(400).json({ error: "No password set for this account" });
        return;
      }
      const compareFn = (bcrypt as unknown as { compare?: (p: string, h: string) => Promise<boolean>; default?: { compare: (p: string, h: string) => Promise<boolean> } }).compare
        ?? (bcrypt as unknown as { default?: { compare: (p: string, h: string) => Promise<boolean> } }).default?.compare;
      const valid = compareFn ? await compareFn(currentPassword, full.passwordHash) : await (bcrypt as unknown as { compare: (p: string, h: string) => Promise<boolean> }).compare(currentPassword, full.passwordHash);
      if (!valid) {
        res.status(401).json({ error: "Current password is incorrect" });
        return;
      }
      const hashFn = (bcrypt as unknown as { hash?: (p: string, r: number) => Promise<string>; default?: { hash: (p: string, r: number) => Promise<string> } }).hash
        ?? (bcrypt as unknown as { default?: { hash: (p: string, r: number) => Promise<string> } }).default?.hash;
      const hashed = hashFn ? await hashFn(newPassword, 10) : await (bcrypt as unknown as { hash: (p: string, r: number) => Promise<string> }).hash(newPassword, 10);
      // Bumps credentialsChangedAt, so every session issued before this point
      // is rejected — including device ids that were never registered and so
      // cannot be enumerated by revokeAllDevicesForUser.
      const credentialsChangedAt = await db.updateUserPasswordHashById(user.id, hashed);
      // Sign out every other device; the current one keeps its session.
      await revokeAllDevicesForUser(user.id, user.sessionDeviceId);
      // Re-mint the caller's own session under the new epoch (their existing
      // token predates the change and would otherwise be rejected), and hand
      // it back so Bearer-token clients can persist it.
      const freshToken = await sdk.createSessionToken(user.openId, {
        name: user.name || "",
        deviceId: user.sessionDeviceId ?? undefined,
        credentialsChangedAt,
      });
      res.cookie(COOKIE_NAME, freshToken, {
        ...getSessionCookieOptions(req),
        maxAge: SESSION_MS,
      });
      res.json({ success: true, sessionToken: freshToken });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("Invalid session") || msg.includes("User not found")) {
        res.status(401).json({ error: "Not authenticated" });
        return;
      }
      console.error("[Auth] change-password failed", e);
      res.status(400).json({ error: "Request failed. Please try again." });
    }
  });

  app.post("/api/auth/delete-account", async (req: Request, res: Response) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (
        !(await assertDeviceAllowed(
          res,
          user.id,
          deviceIdFromReq(req),
          user.sessionDeviceId,
        ))
      )
        return;
      const { confirm } = req.body ?? {};
      if (confirm !== "DELETE") {
        res.status(400).json({ error: 'confirm must be "DELETE"' });
        return;
      }
      await db.deleteUserById(user.id);
      const cookieOptions = getSessionCookieOptions(req);
      res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      res.json({ success: true });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("Invalid session") || msg.includes("User not found")) {
        res.status(401).json({ error: "Not authenticated" });
        return;
      }
      console.error("[Auth] delete-account failed", e);
      res
        .status(400)
        .json({ error: safeAuthErrorMessage(e, "Request failed. Please try again.") });
    }
  });

  app.post("/api/auth/resend-verification", async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`resend-verification:${ip}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }
      const user = await sdk.authenticateRequest(req);
      if (
        !(await assertDeviceAllowed(
          res,
          user.id,
          deviceIdFromReq(req),
          user.sessionDeviceId,
        ))
      )
        return;
      if ((user as any).emailVerified) {
        res.json({ success: true, alreadyVerified: true });
        return;
      }
      // Per-account bucket alongside the per-IP one above: an authenticated
      // caller rotating egress addresses must not spam token issuance.
      if (!checkAuthRateLimit(`resend:${user.id}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }
      const email = (user as any).email ?? "";
      const token = randomUUID();
      const expiresAt = Date.now() + PASSWORD_RESET_TTL_MS;
      await db.createEmailVerificationToken(user.id, hashToken(token), expiresAt);
      if (email) {
        const base = webBaseUrl();
        const link = base
          ? `${base}/verify-email?token=${encodeURIComponent(token)}`
          : "";
        await sendEmail({
          to: email,
          subject: "Verify your OmniShop email",
          text:
            `Confirm your email address.\n\n` +
            (link
              ? `Verify here (expires in 1 hour): ${link}\n\n`
              : `Use this verification token in the app (expires in 1 hour): ${token}\n\n`) +
            `If you did not request this, you can ignore this email.`,
          html:
            `<p>Confirm your email address.</p>` +
            (link
              ? `<p><a href="${link}">Verify your email</a> (expires in 1 hour).</p>`
              : `<p>Use this verification token in the app (expires in 1 hour): <code>${token}</code></p>`) +
            `<p>If you did not request this, you can ignore this email.</p>`,
        });
      }
      res.json({ success: true });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("Invalid session") || msg.includes("User not found")) {
        res.status(401).json({ error: "Not authenticated" });
        return;
      }
      console.error("[Auth] resend-verification failed", e);
      res.status(400).json({ error: "Request failed. Please try again." });
    }
  });

  app.post("/api/auth/verify", async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`verify:${ip}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }
      const { token } = req.body ?? {};
      if (!token || typeof token !== "string" || !token.trim()) {
        res.status(400).json({ error: "token is required" });
        return;
      }
      const tokenHash = hashToken(token.trim());
      const row = await db.consumeEmailVerificationToken(tokenHash);
      if (!row) {
        res.status(400).json({ error: "Invalid or expired token" });
        return;
      }
      await db.setUserEmailVerified(row.userId);
      res.json({ success: true });
    } catch (e: unknown) {
      console.error("[Auth] verify failed", e);
      res
        .status(400)
        .json({ error: safeAuthErrorMessage(e, "Verification failed") });
    }
  });
}
