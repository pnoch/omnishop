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

export function createPlainFetch(
  cookieJar?: import("impit").ImpitOptions["cookieJar"],
) {
  let client: Promise<import("impit").Impit | null> | undefined;
  return async (url: string, init?: PlainInit): Promise<PlainResponse> => {
    if (shouldUseImpit()) {
      client ??= import("impit")
        .then(
          ({ Impit }) =>
            new Impit({ browser: "chrome", timeout: 20_000, cookieJar }),
        )
        .catch(() => null);
      const impit = await client;
      if (impit) return impit.fetch(url, init);
    }
    return fetch(url, init as RequestInit);
  };
}

export const plainFetch = createPlainFetch();
