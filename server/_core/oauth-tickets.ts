import { randomUUID } from "crypto";

// ─── Single-use OAuth tickets ───────────────────────────────────────────────
// A provider callback never hands the app a raw session token. It mints a
// short-lived, device-bound ticket; the app redeems it over POST, once.

const OAUTH_TICKET_TTL_MS = 5 * 60 * 1000;

interface OAuthTicket {
  openId: string;
  deviceId?: string;
  expires: number;
}

const oauthTickets = new Map<string, OAuthTicket>();

function pruneTickets(now: number) {
  for (const [key, ticket] of oauthTickets) {
    if (ticket.expires <= now) oauthTickets.delete(key);
  }
  if (oauthTickets.size > 1000) {
    const oldest = [...oauthTickets.entries()].sort(
      (a, b) => a[1].expires - b[1].expires,
    )[0];
    if (oldest) oauthTickets.delete(oldest[0]);
  }
}

export function issueOAuthTicket(openId: string, deviceId?: string): string {
  pruneTickets(Date.now());
  const ticket = randomUUID();
  oauthTickets.set(ticket, {
    openId,
    deviceId,
    expires: Date.now() + OAUTH_TICKET_TTL_MS,
  });
  return ticket;
}

export function redeemOAuthTicket(
  ticket: string,
  deviceId?: string,
): { openId: string } | null {
  const entry = oauthTickets.get(ticket);
  if (!entry) return null;
  oauthTickets.delete(ticket);
  if (entry.expires <= Date.now()) return null;
  // Device binding kills fixation: a ticket minted for one device cannot be
  // redeemed from another.
  if (entry.deviceId && entry.deviceId !== deviceId) return null;
  return { openId: entry.openId };
}
