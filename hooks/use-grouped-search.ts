import { useEffect, useState } from "react";
import {
  groupResults,
  searchTerms,
  type CatalogItem,
} from "../lib/grouped-search";
import { comparisonSettings } from "../lib/search-offers";
import { convertPrice } from "../lib/currency";
import {
  EBAY_SEARCH_QUERY_MAX,
  usedOffers,
  orderEbayOffers,
  type EbaySearchResult,
  alternatePartsQueries,
  partQuery,
  regionalSearchLinks,
  usedPartsUrl,
} from "../shared/ebay-search";
import type { PartsIntent } from "../shared/src/shopping-query";
import { rrrSearchUrl } from "../shared/rrr-search";
import type { RrrSearchResult } from "../shared/rrr-search";
import {
  webQuery,
  webStatus,
  webFallbacks,
  type SearchOffer,
  type WebDiscovery,
} from "../shared/web-discovery";
import type { AppSettings, Product } from "../lib/types";
import { PRICE_SNAPSHOT_TTL_MS, isPlausiblePrice } from "../shared/const";
import { getDistributorById } from "@shared/distributors";
import { withTimeout } from "../lib/with-timeout";
import { SAMPLE_LISTINGS } from "../lib/sample-data";

export interface SearchApi {
  cache: (id: string) => Promise<SearchOffer[]>;
  settings: () => Promise<Partial<AppSettings>>;
  web: (query: string) => Promise<WebDiscovery>;
  ebay: (
    query: string,
    opts: { usedParts: boolean; force: boolean },
  ) => Promise<EbaySearchResult>;
  rrr: (code: string, opts: { force: boolean }) => Promise<RrrSearchResult>;
}
type State = {
  key: string;
  query: string;
  expanded: Record<string, boolean>;
  costs: Record<string, string>;
  cache: Record<string, SearchOffer[] | "loading" | "error">;
  web?: WebDiscovery | { kind: "loading" };
  ebay?: EbaySearchResult;
  rrr?: RrrSearchResult;
  retryE: number;
  retryR: number;
  lowest: boolean;
  refinement: string;
};
function initial(query: string, key: string): State & { session: symbol } {
  return {
    key,
    session: Symbol(),
    query,
    expanded: {},
    costs: {},
    cache: {},
    retryE: 0,
    retryR: 0,
    lowest: false,
    refinement: "",
  };
}

function localOffers(products: Product[], now: number) {
  const rows: SearchOffer[] = [];
  for (const p of products)
    for (const l of p.listings ?? []) {
      const fetchedAt = Date.parse(l.lastChecked);
      const seller = getDistributorById(l.distributorId);
      if (
        !seller ||
        l.productId !== p.id ||
        SAMPLE_LISTINGS[p.id]?.some(
          (sample) =>
            sample.distributorId === l.distributorId &&
            sample.url === l.url &&
            sample.price === l.price,
        ) ||
        seller.currency !== l.currency ||
        l.priceSource === "manual" ||
        l.stockStatus !== "in_stock" ||
        !isPlausiblePrice(l.price) ||
        !(now >= fetchedAt && now - fetchedAt < PRICE_SNAPSHOT_TTL_MS)
      )
        continue;
      if (
        l.url.replace(/^https:\/\/www\./, "https://").split("/")[2] !==
          seller.website
            .replace(/^https:\/\/www\./, "https://")
            .split("/")[2] ||
        !l.url.startsWith("https://")
      )
        continue;
      rows.push({
        ...l,
        productId: p.id,
        modelNumber: p.modelNumber,
        category: p.category,
        stockStatus: "in_stock",
        fetchedAt,
      });
    }
  return rows;
}
export function useGroupedSearch(
  query: string,
  catalog: CatalogItem[],
  submitted: boolean,
  api: SearchApi,
  watchlist: Product[] = [],
  manual?: PartsIntent,
) {
  const [settings, setSettings] = useState<Partial<AppSettings>>({});
  const request = searchTerms(query);
  const { delivery, budget } = request;
  const intent = manual ?? request.intent;
  const original = manual
    ? (partQuery(manual.mode, manual.values).query ?? request.terms)
    : request.terms;
  const alternatives = intent ? alternatePartsQueries(original) : [];
  const key = JSON.stringify([query, intent?.mode, original]);
  const [state, setState] = useState(() => initial(query, key));
  if (state.key !== key) setState(initial(query, key));
  const { session } = state;
  const { refinement } = state;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const terms = alternatives.includes(refinement) ? refinement : original;
  const usedParts = !!intent;
  const eligible =
    terms.length >= 2 &&
    terms.length <= EBAY_SEARCH_QUERY_MAX &&
    !/^https?:\/\//i.test(terms);
  const code = submitted && intent?.mode === "oem" ? terms : "";
  const { retryE, retryR } = state;
  const { settings: loadSettings, ebay, rrr } = api;
  useEffect(() => {
    let active = true;
    void loadSettings()
      .then((s) => {
        if (active) setSettings(s);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [loadSettings]);
  useEffect(() => {
    if (!eligible) return;
    let active = true;
    const timer = setTimeout(async () => {
      const result = await ebay(terms, { usedParts, force: retryE > 0 }).catch(
        (): EbaySearchResult => ({ kind: "unavailable", reason: "network" }),
      );
      if (active)
        setState((s) =>
          s.session !== session || s.refinement !== refinement
            ? s
            : {
                ...s,
                ebay: usedParts ? usedOffers(result) : result,
              },
        );
    }, 700);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [terms, eligible, usedParts, retryE, ebay, session, refinement]);
  useEffect(() => {
    if (!code) return;
    let active = true;
    void rrr(code, { force: retryR > 0 })
      .catch((): RrrSearchResult => ({
        kind: "unavailable",
        reason: "network",
      }))
      .then((result) => {
        if (active)
          setState((s) => (s.session === session ? { ...s, rrr: result } : s));
      });
    return () => {
      active = false;
    };
  }, [code, retryR, rrr, session]);
  function update(change: (s: State) => State) {
    setState((s) =>
      s.session === state.session ? { ...change(s), session: s.session } : s,
    );
  }
  function expand(id: string) {
    update((s) => ({
      ...s,
      expanded: { ...s.expanded, [id]: !s.expanded[id] },
    }));
    if (
      !catalog.some((p) => p.id === id) ||
      (state.cache[id] && state.cache[id] !== "error")
    )
      return;
    update((s) => ({ ...s, cache: { ...s.cache, [id]: "loading" } }));
    void withTimeout(api.cache(id), 6000)
      .catch(() => null)
      .then((rows) =>
        update((s) => ({ ...s, cache: { ...s.cache, [id]: rows ?? "error" } })),
      );
  }
  const text = webQuery(query);
  async function search() {
    if (!text || state.web?.kind === "loading") return;
    update((s) => ({ ...s, web: { kind: "loading" } }));
    const web = await withTimeout(api.web(text), 11000).catch(() => null);
    update((s) => ({ ...s, web: web ?? { kind: "unavailable" } }));
  }
  const home = comparisonSettings(settings, delivery);
  const web = state.web;
  const ebayRows = state.ebay?.kind === "results" ? state.ebay.listings : [];
  const offers = [
    ...(web && "offers" in web ? (web.offers ?? []) : []),
    ...Object.values(state.cache).flatMap((v) => (Array.isArray(v) ? v : [])),
    ...localOffers(watchlist, now),
  ]
    .filter((o) => now - o.fetchedAt < PRICE_SNAPSHOT_TTL_MS)
    .sort((a, b) => b.fetchedAt - a.fetchedAt);
  const groups = groupResults({
    catalog,
    offers,
    code,
    ebay: state.lowest
      ? orderEbayOffers(
          ebayRows,
          settings.displayCurrency || "USD",
          convertPrice,
        )
      : ebayRows,
    rrr: state.rrr?.kind === "results" ? state.rrr.listings : [],
    links: web?.kind === "results" ? web.links : [],
  });
  const stores = eligible
    ? [
        {
          label: "Search eBay",
          url: usedParts
            ? usedPartsUrl(terms)
            : `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(terms)}`,
        },
        ...regionalSearchLinks(terms, usedParts),
      ]
    : [];
  if (code)
    stores.unshift({
      label: "Open RRR used-parts search",
      url: rrrSearchUrl(code),
    });
  if (intent?.mode === "vehicle")
    stores.unshift({ label: "Open RRR by vehicle", url: "https://rrr.lt/en" });
  return {
    ...state,
    groups,
    home,
    budget,
    intent,
    terms,
    original,
    alternatives,
    stores,
    refine: (value: string) => {
      update((s) => ({ ...s, refinement: value, ebay: undefined, retryE: 0 }));
    },
    eligible,
    code,
    expand,
    search,
    text,
    webMessage: web ? webStatus[web.kind] : null,
    fallbacks: web && text ? webFallbacks(text) : [],
    destinationConflict: !!delivery && !home.shipToCountry,
    loading:
      (eligible && !state.ebay) ||
      (!!code && !state.rrr) ||
      web?.kind === "loading",
    quote: (id: string, value: string) =>
      update((s) => ({ ...s, costs: { ...s.costs, [id]: value } })),
    retryEbay: () =>
      update((s) => ({ ...s, ebay: undefined, retryE: s.retryE + 1 })),
    retryRrr: () =>
      update((s) => ({ ...s, rrr: undefined, retryR: s.retryR + 1 })),
    togglePrice: () => update((s) => ({ ...s, lowest: !s.lowest })),
  };
}
export type GroupedSearch = ReturnType<typeof useGroupedSearch>;
