import { useState } from "react";
import { compareSearchOffers, webPrice } from "../lib/search-offers";
import type { AppSettings } from "../lib/types";
import {
  type WebDiscovery,
  webFallbacks,
  webStatus,
} from "../shared/web-discovery";

// Each search panel is keyed by query so a late response cannot replace a newer search.
export function useWebDiscovery(
  query: string,
  load: (text: string) => Promise<WebDiscovery>,
  getSettings: () => Promise<AppSettings>,
) {
  const [settings, setSettings] = useState<Partial<AppSettings>>({});
  const [state, setState] = useState<WebDiscovery | { kind: "loading" }>();
  async function search() {
    if (state?.kind === "loading") return;
    setState({ kind: "loading" });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<WebDiscovery>((resolve) => {
        timer = setTimeout(() => resolve({ kind: "unavailable" }), 11000);
      });
      const result = await Promise.race([load(query), timeout]);
      if (result.offers?.length)
        setSettings(await getSettings().catch(() => ({})));
      setState(result);
    } catch {
      setState({ kind: "unavailable" });
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    search,
    status: state ? webStatus[state.kind] : null,
    offers:
      state && "offers" in state && state.offers
        ? compareSearchOffers(state.offers, settings)
        : [],
    links:
      state?.kind === "results"
        ? state.links.map((link) => ({ ...link, priceLabel: webPrice(link) }))
        : [],
    fallbacks: state ? webFallbacks(query) : [],
  };
}
