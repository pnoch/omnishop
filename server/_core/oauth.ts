import type { Express } from "express";
import { registerOAuthEmailRoutes } from "./oauth-email-routes";
import { registerOAuthProviderRoutes } from "./oauth-provider-routes";

// The state and ticket implementation lives in ./oauth-state.ts and
// ./oauth-tickets.ts. Re-export the tested surface so existing imports keep
// working while the auth file stays small.
export { oauthStateNonce, signOAuthState, verifyOAuthState } from "./oauth-state";

export function registerOAuthRoutes(app: Express) {
  registerOAuthEmailRoutes(app);
  registerOAuthProviderRoutes(app);
}
