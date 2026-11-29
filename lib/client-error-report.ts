import { Platform } from "react-native";

/**
 * Report a client-side crash to the API, which forwards it to the configured
 * error reporter. Fire-and-forget: a failed report must never mask the original
 * error or delay the fallback UI.
 *
 * Deliberately does not import `constants/oauth` (which reaches expo-router):
 * error boundaries are imported by route modules, and a boundary must stay
 * cheap to import — in tests and on a route that is crashing.
 *
 * Only the message, stack, and the current route path are sent — never query
 * strings (share tokens live there), user ids, or storage contents.
 */
function apiBaseUrl(): string {
  const env = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (env) return env.replace(/\/+$/, "");
  if (Platform.OS === "web" && typeof window !== "undefined") {
    // The web export is served by the API itself, so same-origin is the API.
    return window.location.origin;
  }
  return "";
}

export function reportClientError(
  error: unknown,
  source: "app" | "route",
): void {
  try {
    const base = apiBaseUrl();
    if (!base) return;

    const err = error instanceof Error ? error : new Error(String(error));
    const body = JSON.stringify({
      message: err.message.slice(0, 500),
      stack: err.stack?.slice(0, 8_000),
      // window.location is only present on web; native routes are unknown here.
      route:
        Platform.OS === "web" && typeof window !== "undefined"
          ? window.location.pathname
          : undefined,
      source,
      platform: Platform.OS,
    });

    void fetch(`${base}/api/client-errors`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      // Keep the request alive across a navigation the fallback may trigger.
      keepalive: true,
    }).catch(() => {
      // Best-effort: the fallback is already showing.
    });
  } catch {
    // Never let reporting throw inside an error boundary.
  }
}
