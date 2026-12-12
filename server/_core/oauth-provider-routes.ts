import { COOKIE_NAME, SESSION_MS } from "../../shared/const.js";
import type { Express, Request, Response } from "express";
import { parse as parseCookieHeader } from "cookie";
import * as db from "../db";
import { unrevokeDevice } from "../devices";
import { fetchWithTimeout } from "../fetch-timeout";
import { sdk } from "./sdk";
import { getSessionCookieOptions } from "./cookies";
import {
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_MS,
  constantTimeEqual,
  oauthStateNonce,
  signOAuthState,
  verifyOAuthState,
} from "./oauth-state";
import { issueOAuthTicket, redeemOAuthTicket } from "./oauth-tickets";
import {
  buildUserResponse,
  checkAuthRateLimit,
  getClientIp,
  safeAuthErrorMessage,
} from "./oauth-common";

export function registerOAuthProviderRoutes(app: Express) {
  function oauthBases() {
    const apiBase =
      process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "";
    const webBase =
      process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/$/, "") ?? apiBase;
    return {
      apiBase,
      webBase,
      oauthRedirect: `${apiBase || webBase}/api/oauth/callback`,
    };
  }

  // `productstockfinder` is the pre-rebrand scheme. Keep accepting it so an
  // app installed before the rename can still complete an OAuth login.
  function nativeSchemeOf(uri: string): "omnishop" | "productstockfinder" | null {
    if (uri.startsWith("omnishop:")) return "omnishop";
    if (uri.startsWith("productstockfinder:")) return "productstockfinder";
    return null;
  }

  function resolveSafeRedirectUri(input: string, webBase: string): string {
    const trimmed = input.trim();
    if (!trimmed) return "/";
    // Relative app paths and the native deep-link scheme are always safe.
    // Reject backslash-prefixed paths: browsers treat "\" as "/" for special
    // schemes, so "/\evil.com" resolves to https://evil.com (open redirect).
    if (
      trimmed.startsWith("/") &&
      !trimmed.startsWith("//") &&
      !trimmed.startsWith("/\\")
    ) {
      return trimmed;
    }
    if (nativeSchemeOf(trimmed)) return trimmed;
    try {
      const url = new URL(trimmed);
      if (webBase) {
        const base = new URL(webBase);
        if (url.origin === base.origin) return trimmed;
      }
    } catch {
      // fall through to "/"
    }
    return "/";
  }

  function googleOAuthConfig() {
    const clientId =
      process.env.GOOGLE_CLIENT_ID ??
      process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ??
      "";
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET ?? "";
    return {
      configured: clientId.trim().length > 0 && clientSecret.trim().length > 0,
      clientId: clientId.trim(),
      clientSecret: clientSecret.trim(),
    };
  }

  function appleOAuthConfig() {
    const clientId =
      process.env.APPLE_CLIENT_ID ?? process.env.EXPO_PUBLIC_APPLE_CLIENT_ID ?? "";
    const teamId = process.env.APPLE_TEAM_ID ?? "";
    const keyId = process.env.APPLE_KEY_ID ?? "";
    const privateKey = process.env.APPLE_PRIVATE_KEY ?? "";
    return {
      configured:
        clientId.trim().length > 0 &&
        teamId.trim().length > 0 &&
        keyId.trim().length > 0 &&
        privateKey.trim().length > 0,
      clientId: clientId.trim(),
      teamId: teamId.trim(),
      keyId: keyId.trim(),
      privateKey,
    };
  }

  async function exchangeGoogleCode(
    code: string,
    redirectUri: string,
  ): Promise<{ sub: string; email: string; name: string; emailVerified: boolean } | null> {
    const { clientId, clientSecret } = googleOAuthConfig();
    if (!clientId || !clientSecret) return null;
    try {
      const tokenRes = await fetchWithTimeout("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }).toString(),
      });
      if (!tokenRes.ok) return null;
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) return null;
      const userRes = await fetchWithTimeout("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (!userRes.ok) return null;
      const profile = (await userRes.json()) as {
        sub?: string;
        email?: string;
        name?: string;
        email_verified?: boolean;
      };
      if (!profile.sub || !profile.email) return null;
      return {
        sub: profile.sub,
        email: profile.email,
        name: profile.name ?? profile.email,
        emailVerified: profile.email_verified === true,
      };
    } catch {
      return null;
    }
  }

  async function exchangeAppleCode(
    code: string,
  ): Promise<{ sub: string; email: string; name: string; emailVerified: boolean } | null> {
    const config = appleOAuthConfig();
    if (!config.configured) return null;
    try {
      const { SignJWT, importPKCS8, jwtVerify, createRemoteJWKSet } = await import("jose");
      const now = Math.floor(Date.now() / 1000);
      const privateKey = await importPKCS8(
        config.privateKey.replace(/\\n/g, "\n"),
        "ES256",
      );
      const clientSecret = await new SignJWT({})
        .setProtectedHeader({ alg: "ES256", kid: config.keyId })
        .setIssuer(config.teamId)
        .setSubject(config.clientId)
        .setAudience("https://appleid.apple.com")
        .setIssuedAt(now)
        .setExpirationTime(now + 300)
        .sign(privateKey);
      const tokenRes = await fetchWithTimeout("https://appleid.apple.com/auth/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: config.clientId,
          client_secret: clientSecret,
          grant_type: "authorization_code",
        }).toString(),
      });
      if (!tokenRes.ok) return null;
      const tokenData = (await tokenRes.json()) as { id_token?: string };
      if (!tokenData.id_token) return null;
      const jwks = createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys"));
      const { payload } = await jwtVerify(tokenData.id_token, jwks, {
        issuer: "https://appleid.apple.com",
        audience: config.clientId,
        // Defense in depth: only Apple's RS256 key may sign this.
        algorithms: ["RS256"],
      });
      const sub = payload.sub;
      const email = payload.email;
      if (typeof sub !== "string" || typeof email !== "string") return null;
      return {
        sub,
        email,
        name: email,
        // Apple sends email_verified as a string ("true") or boolean.
        emailVerified:
          payload.email_verified === true || payload.email_verified === "true",
      };
    } catch {
      return null;
    }
  }

  function errorRedirect(res: Response, message: string) {
    const params = new URLSearchParams({ error: message });
    res.redirect(302, `/oauth/callback?${params.toString()}`);
  }

  // Apple uses response_mode=form_post, so the authorization response arrives
  // as a POST body; Google uses a GET query. Accept both with one handler.
  const oauthCallbackHandler = async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`oauth-callback:${ip}`)) {
        errorRedirect(res, "rate_limited");
        return;
      }
      const src = { ...(req.query as Record<string, unknown>), ...(req.body as Record<string, unknown> ?? {}) };
      const pick = (k: string): string | undefined =>
        typeof src[k] === "string" ? (src[k] as string) : undefined;
      const providerError = pick("error");
      const rawState = pick("state") ?? "";
      const state = verifyOAuthState(rawState);
      if (!state) {
        errorRedirect(res, "invalid_state");
        return;
      }
      // Login-CSRF guard (see /start): the web flow must echo the nonce cookie.
      // Only the custom-scheme redirect is native; a deviceId alone must not
      // exempt an http(s) redirect, or an attacker can skip the nonce check.
      const isNativeFlow = nativeSchemeOf(state.redirectUri) !== null;
      if (!isNativeFlow) {
        const cookies = parseCookieHeader(req.headers.cookie ?? "");
        if (
          !constantTimeEqual(cookies[OAUTH_STATE_COOKIE] ?? "", state.nonce)
        ) {
          res.clearCookie(OAUTH_STATE_COOKIE, getSessionCookieOptions(req));
          errorRedirect(res, "invalid_state");
          return;
        }
      }
      res.clearCookie(OAUTH_STATE_COOKIE, getSessionCookieOptions(req));
      if (providerError) {
        errorRedirect(res, providerError);
        return;
      }
      const code = pick("code") ?? "";
      if (!code) {
        errorRedirect(res, "missing_code");
        return;
      }
      const { oauthRedirect, webBase } = oauthBases();
      const profile =
        state.provider === "apple"
          ? await exchangeAppleCode(code)
          : await exchangeGoogleCode(code, oauthRedirect);
      if (!profile) {
        errorRedirect(res, "exchange_failed");
        return;
      }
      const openId = `${state.provider}:${profile.sub}`;
      // If an account already exists for this email (e.g. registered with a
      // password), link the OAuth identity to it instead of letting the unique
      // email index silently update the row and leave the old openId.
      const existingByEmail = await db.getUserByEmail(
        profile.email.toLowerCase(),
      );
      // Only link when the provider vouches for the email. Linking on an
      // unverified email lets an attacker pre-register a victim's address and
      // then share the account once the victim signs in with OAuth.
      if (
        existingByEmail &&
        existingByEmail.openId !== openId &&
        profile.emailVerified
      ) {
        await db.linkUserOpenIdByEmail(
          profile.email.toLowerCase(),
          openId,
        );
      } else if (existingByEmail && existingByEmail.openId !== openId) {
        // Unverified email collides with an existing account: refuse rather
        // than silently creating a second row that violates the unique index.
        errorRedirect(res, "email_in_use");
        return;
      }
      await db.upsertUser({
        openId,
        email: profile.email.toLowerCase(),
        name: profile.name,
        loginMethod: state.provider,
        lastSignedIn: new Date(),
      } as never);
      const user = await db.getUserByOpenId(openId);
      if (!user) {
        errorRedirect(res, "provisioning_failed");
        return;
      }
      // Signing in proves the current credentials, so lift the user's wildcard
      // revocation (exactly as /api/auth/login does). Without this a fresh
      // OAuth session was still rejected after a password change — the web
      // callback is device-less, and /api/auth/me sends no device header, so the
      // app appeared signed out while tRPC kept working.
      await unrevokeDevice(user.id, state.deviceId ?? "*");
      const sessionToken = await sdk.createSessionToken(openId, {
        name: profile.name,
        deviceId: state.deviceId,
        credentialsChangedAt: Number(
          (user as { credentialsChangedAt?: number }).credentialsChangedAt ?? 0,
        ),
      });
      const nativeScheme = nativeSchemeOf(state.redirectUri);
      if (nativeScheme) {
        const ticket = issueOAuthTicket(openId, state.deviceId);
        const safeRedirect = resolveSafeRedirectUri(state.redirectUri, webBase);
        if (safeRedirect.startsWith("http://") || safeRedirect.startsWith("https://")) {
          const sep = safeRedirect.includes("?") ? "&" : "?";
          res.redirect(302, `${safeRedirect}${sep}ticket=${encodeURIComponent(ticket)}`);
          return;
        }
        const params = new URLSearchParams({ ticket });
        res.redirect(302, `${nativeScheme}:/oauth/callback?${params.toString()}`);
        return;
      }
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: SESSION_MS });
      res.redirect(302, resolveSafeRedirectUri(state.redirectUri, webBase));
    } catch (error) {
      console.error("[Auth] OAuth callback failed", error);
      errorRedirect(res, "callback_failed");
    }
  };
  app.get("/api/oauth/callback", oauthCallbackHandler);
  app.post("/api/oauth/callback", oauthCallbackHandler);

  app.post("/api/auth/oauth/consume", async (req: Request, res: Response) => {
    try {
      const ip = getClientIp(req);
      if (!checkAuthRateLimit(`oauth-consume:${ip}`)) {
        res.status(429).json({ error: "Too many requests. Try again shortly." });
        return;
      }
      const { ticket, deviceId } = req.body ?? {};
      if (typeof ticket !== "string" || !ticket) {
        res.status(400).json({ error: "ticket is required" });
        return;
      }
      const redeemed = redeemOAuthTicket(
        ticket,
        typeof deviceId === "string" ? deviceId : undefined,
      );
      if (!redeemed) {
        res.status(400).json({ error: "Invalid or expired ticket" });
        return;
      }
      const user = await db.getUserByOpenId(redeemed.openId);
      if (!user) {
        res.status(400).json({ error: "Invalid or expired ticket" });
        return;
      }
      await unrevokeDevice(
        user.id,
        typeof deviceId === "string" ? deviceId : "*",
      );
      const sessionToken = await sdk.createSessionToken(redeemed.openId, {
        name: user.name ?? "",
        deviceId: typeof deviceId === "string" ? deviceId : undefined,
        credentialsChangedAt: Number(
          (user as { credentialsChangedAt?: number }).credentialsChangedAt ?? 0,
        ),
      });
      res.json({ sessionToken, user: buildUserResponse(user) });
    } catch (error) {
      console.error("[Auth] OAuth consume failed", error);
      res
        .status(400)
        .json({ error: safeAuthErrorMessage(error, "Sign-in failed") });
    }
  });

  app.get("/api/auth/oauth/providers", (req: Request, res: Response) => {
    if (!checkAuthRateLimit(`oauth-providers:${getClientIp(req)}`)) {
      res.status(429).json({ error: "Too many requests. Try again shortly." });
      return;
    }
    res.json({
      google: googleOAuthConfig().configured,
      apple: appleOAuthConfig().configured,
    });
  });

  app.get("/api/auth/oauth/start", (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkAuthRateLimit(`oauth-start:${ip}`)) {
      res.status(429).json({ error: "Too many requests. Try again shortly." });
      return;
    }
    const provider = String(req.query.provider ?? "").toLowerCase();
    if (!["google", "apple"].includes(provider)) {
      res.status(400).json({ error: "invalid provider; expected google or apple" });
      return;
    }
    const providerConfig =
      provider === "google" ? googleOAuthConfig() : appleOAuthConfig();
    if (!providerConfig.configured) {
      res
        .status(503)
        .json({ error: `${provider} sign-in is not configured on this server` });
      return;
    }
    const { webBase } = oauthBases();
    // Sanitize before signing: the state envelope must never carry an
    // attacker-controlled redirect target, even though the callback
    // re-validates on use (defense in depth).
    const rawRedirectUri =
      typeof req.query.redirectUri === "string" && req.query.redirectUri
        ? String(req.query.redirectUri)
        : "";
    const redirectUri = resolveSafeRedirectUri(rawRedirectUri, webBase);
    const deviceId =
      typeof req.query.deviceId === "string" && req.query.deviceId
        ? String(req.query.deviceId)
        : typeof req.headers["x-device-id"] === "string"
          ? String(req.headers["x-device-id"])
          : undefined;
    const state = signOAuthState({
      redirectUri,
      deviceId,
      provider,
    });
    // Bind the state to the initiating browser. The signature + single-use
    // nonce stop replay but not login CSRF: an attacker could start the flow
    // with their own account, capture the callback URL, and lure the victim to
    // open it, installing the attacker's session in the victim's browser.
    const stateNonce = oauthStateNonce(state);
    if (stateNonce) {
      res.cookie(OAUTH_STATE_COOKIE, stateNonce, {
        ...getSessionCookieOptions(req),
        // Apple posts the callback cross-site (response_mode=form_post), where a
        // Lax cookie is not sent at all; Apple requires HTTPS, so None is safe.
        ...(provider === "apple"
          ? { sameSite: "none" as const, secure: true }
          : {}),
        maxAge: OAUTH_STATE_TTL_MS,
      });
    }
    const { oauthRedirect } = oauthBases();

    const url =
      provider === "google"
        ? `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
            client_id: providerConfig.clientId,
            redirect_uri: oauthRedirect,
            response_type: "code",
            scope: "openid email profile",
            state,
            prompt: "select_account",
          }).toString()}`
        : `https://appleid.apple.com/auth/authorize?${new URLSearchParams({
            client_id: providerConfig.clientId,
            redirect_uri: oauthRedirect,
            response_type: "code",
            scope: "name email",
            state,
            response_mode: "form_post",
          }).toString()}`;
    res.json({ url });
  });

}
