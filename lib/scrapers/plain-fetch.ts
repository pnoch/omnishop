// lib/scrapers/plain-fetch.ts
//
// The server fetches plain HTTP with `impit` (a Chrome-shaped TLS/JA4
// fingerprint), which passes TLS-fingerprint gates that undici does not.
// Mobile/web/tests use the global `fetch` so the React Native path and the
// fetch-stubbing test suite are unchanged. `impit` is imported lazily so it
// never enters the mobile/web bundle or the node test transform.

export interface PlainResponse {
  status: number;
  statusText: string;
  ok: boolean;
  text(): Promise<string>;
}

interface PlainInit {
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

function shouldUseImpit(): boolean {
  return (
    typeof window === "undefined" &&
    process.env.NODE_ENV !== "test" &&
    !process.env.VITEST
  );
}

interface Cookie {
  name: string;
  value: string;
  expires: number | null;
  secure: boolean;
}

// Host-scoped in-memory jar: keeps per-site sessions alive across requests
// while never sending one site's cookies to another host.
export function createMemoryCookieJar() {
  const sites = new Map<string, Map<string, Cookie>>();
  const hostFor = (url: string) => {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return "";
    }
  };
  const domainMatches = (host: string, domain: string) =>
    !domain || host === domain || host.endsWith(`.${domain}`) ||
    domain.endsWith(`.${host}`);
  return {
    async setCookie(cookie: string, url: string) {
      const host = hostFor(url);
      if (!host) return;
      const parts = cookie.split(";").map((part) => part.trim());
      const pair = parts[0] ?? "";
      const split = pair.indexOf("=");
      if (split <= 0) return;
      const name = pair.slice(0, split).trim();
      const value = pair.slice(split + 1).trim();
      if (!name) return;
      let domain = host;
      let expires: number | null = null;
      let secure = false;
      for (const part of parts.slice(1)) {
        const index = part.indexOf("=");
        const key = (index < 0 ? part : part.slice(0, index)).trim().toLowerCase();
        const val = index < 0 ? "" : part.slice(index + 1).trim();
        if (key === "domain" && val) domain = val.replace(/^\./, "").toLowerCase();
        else if (key === "secure") secure = true;
        else if (key === "max-age") {
          const seconds = Number(val);
          if (Number.isFinite(seconds)) expires = Date.now() + seconds * 1000;
        } else if (key === "expires" && expires === null) {
          const parsed = Date.parse(val);
          if (Number.isFinite(parsed)) expires = parsed;
        }
      }
      if (!domainMatches(host, domain)) return;
      let site = sites.get(domain);
      if (!site) {
        site = new Map();
        sites.set(domain, site);
      }
      if (expires !== null && expires <= Date.now()) site.delete(name);
      else site.set(name, { name, value, expires, secure });
    },
    async getCookieString(url: string) {
      const host = hostFor(url);
      if (!host) return "";
      const now = Date.now();
      const pairs: string[] = [];
      for (const [domain, site] of sites) {
        if (host !== domain && !host.endsWith(`.${domain}`)) continue;
        for (const [name, cookie] of site) {
          if (cookie.expires !== null && cookie.expires <= now) {
            site.delete(name);
            continue;
          }
          if (cookie.secure && !url.toLowerCase().startsWith("https:")) continue;
          pairs.push(`${cookie.name}=${cookie.value}`);
        }
      }
      return pairs.join("; ");
    },
  };
}

let impitInstance: { fetch: (url: string, init?: PlainInit) => Promise<PlainResponse> } | null =
  null;
let impitFailed = false;

async function getImpit() {
  if (impitInstance || impitFailed) return impitInstance;
  try {
    const { Impit } = await import("impit");
    impitInstance = new Impit({
      browser: "chrome",
      timeout: 20_000,
      cookieJar: createMemoryCookieJar(),
    });
    return impitInstance;
  } catch {
    impitFailed = true;
    return null;
  }
}

export async function plainFetch(
  url: string,
  init?: PlainInit,
): Promise<PlainResponse> {
  if (shouldUseImpit()) {
    const impit = await getImpit();
    // A missing/unsupported impit falls back to global fetch; a request error
    // propagates so the caller's retry/breaker logic still applies.
    if (impit) return impit.fetch(url, init);
  }
  return fetch(url, init as RequestInit);
}
