import { useEffect, useRef, useState } from "react";
import {
  groupResults,
  searchTerms,
  type CatalogItem,
} from "../lib/grouped-search";
import {
  budgetLabel,
  comparisonSettings,
  compareSearchOffers,
  currentSearchOffer,
  formatWeightKg,
} from "../lib/search-offers";
import { convertPrice } from "../lib/currency";
import {
  EBAY_SEARCH_QUERY_MAX,
  usedOffers,
  orderEbayOffers,
  type EbaySearchResult,
  type PartCondition,
  alternatePartsQueries,
  describesEradAssembly,
  partQuery,
  regionalSearchLinks,
  usedPartsUrl,
} from "../shared/ebay-search";
import type { PartsIntent } from "../shared/src/shopping-query";
import { rrrCostKey, rrrSearchUrl } from "../shared/rrr-search";
import type { RrrSearchResult } from "../shared/rrr-search";
import {
  webQuery,
  webStatus,
  webFallbacks,
  isSellerUrl,
  storePriceRange,
  type SearchOffer,
  type StoreOptions,
  type WebDiscovery,
  type WebLink,
} from "../shared/web-discovery";
import {
  storeSearchRequest,
  matchingStoreLinks,
  type StoreCategory,
  type StoreModelId,
} from "../shared/store-search";
import type { AppSettings, ParcelEstimate, Product } from "../lib/types";
import { resolveDestination } from "../lib/destination";
import { parcelKey } from "../lib/delivery-routes";
import { PRICE_SNAPSHOT_TTL_MS, isPlausiblePrice } from "../shared/const";
import { getDistributorById } from "@shared/distributors";
import { withTimeout } from "../lib/with-timeout";
import { SAMPLE_LISTINGS } from "../lib/sample-data";
import {
  activeSearchFilterCount,
  emptySearchFilters,
  filterSearchGroups,
  searchFilterOptions,
  type SearchFilters,
} from "../lib/search-filters";

export interface SearchApi {
  cache: (id: string) => Promise<SearchOffer[]>;
  settings: () => Promise<Partial<AppSettings>>;
  updateSettings?: (
    patch: Partial<AppSettings>,
  ) => Promise<Partial<AppSettings>>;
  web: (query: string) => Promise<WebDiscovery>;
  stores?: (
    categories: StoreCategory[],
    models?: StoreModelId[],
  ) => Promise<WebLink[]>;
  storeOptions?: (
    modelNumber: string,
    url?: string,
  ) => Promise<StoreOptions | null>;
  ebay: (
    query: string,
    opts: {
      usedParts: boolean;
      force: boolean;
      partCondition?: PartCondition;
      shipToCountry?: string;
    },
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
  storeLinks?: WebLink[];
  ebay?: EbaySearchResult;
  base?: EbaySearchResult;
  partial?: boolean;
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
      if (!isSellerUrl(l.url, seller)) continue;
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
  relevance = true,
) {
  const [settings, setSettings] = useState<Partial<AppSettings>>({});
  const settingsRef = useRef<Partial<AppSettings>>({});
  const settingsWrites = useRef(Promise.resolve());
  const revision = useRef(0);
  function applySettings(next: Partial<AppSettings>) {
    settingsRef.current = next;
    setSettings(next);
  }
  async function setPreferences(
    patch: Pick<AppSettings, "displayCurrency" | "shipToCountry">,
  ) {
    if (!api.updateSettings)
      throw new Error("Cannot save shopping preferences");
    const saved = await api.updateSettings(patch);
    revision.current++;
    applySettings({ ...settingsRef.current, ...saved });
  }
  async function setSellerQuote(
    productId: string,
    distributorId: string,
    value: string,
    weightKg?: number,
  ) {
    if (!api.updateSettings) throw new Error("Cannot save shipping quote");
    const task = settingsWrites.current.then(async () => {
      const current = settingsRef.current;
      const destination = resolveDestination(
        home.shipToCountry,
        current.displayCurrency || "USD",
        current,
      );
      if (!destination) throw new Error("Choose a destination first");
      const key = parcelKey(destination, productId);
      const quoteKey = `${distributorId}:${destination.countryCode}`;
      const parcel = current.parcelEstimates?.[key];
      const sellerQuotes = { ...(parcel?.sellerQuotes ?? {}) };
      if (value.trim()) sellerQuotes[quoteKey] = value.trim();
      else delete sellerQuotes[quoteKey];
      const existingWeight = parcel?.weight ?? "";
      const nextParcel: ParcelEstimate = {
        weight:
          existingWeight.trim() !== ""
            ? existingWeight
            : value.trim() !== "" &&
                typeof weightKg === "number" &&
                Number.isFinite(weightKg) &&
                weightKg > 0
              ? formatWeightKg(weightKg)
              : existingWeight,
        quotes: parcel?.quotes ?? {},
        ...(parcel?.dimensions ? { dimensions: parcel.dimensions } : {}),
        ...(parcel?.deliveredTarget
          ? { deliveredTarget: parcel.deliveredTarget }
          : {}),
        ...(Object.keys(sellerQuotes).length ? { sellerQuotes } : {}),
      };
      const saved = await api.updateSettings!({
        parcelEstimates: {
          ...(current.parcelEstimates ?? {}),
          [key]: nextParcel,
        },
      });
      revision.current++;
      applySettings({ ...settingsRef.current, ...saved });
    });
    settingsWrites.current = task.catch(() => {});
    return task;
  }
  const request = searchTerms(query);
  const { delivery, budget } = request;
  const home = comparisonSettings(settings, delivery);
  const shipToCountry = home.shipToCountry;
  const intent = manual ?? request.intent;
  const original = manual
    ? (partQuery(manual.mode, manual.values).query ?? request.terms)
    : request.terms;
  const vehicle = intent?.mode === "vehicle";
  const condition = manual ? "used" : request.condition;
  const alternatives = vehicle ? alternatePartsQueries(original) : [];
  const key = JSON.stringify([query, intent?.mode, original, condition]);
  const [state, setState] = useState(() => initial(query, key));
  if (state.key !== key) setState(initial(query, key));
  const [filters, setFilters] = useState<SearchFilters>(emptySearchFilters);
  const updateFilters = (patch: Partial<SearchFilters>) =>
    setFilters((current) => ({ ...current, ...patch }));
  const clearFilters = () => setFilters(emptySearchFilters());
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
  const storesApi = api.stores;
  const storeRequest =
    submitted && !intent && webQuery(query)
      ? storeSearchRequest(terms)
      : { categories: [] as StoreCategory[], models: [] as StoreModelId[] };
  const categories = storeRequest.categories;
  const models = storeRequest.models;
  const categoryKey = categories.join("|");
  const modelKey = models.join("|");
  useEffect(() => {
    if ((!categoryKey && !modelKey) || !storesApi) return;
    let active = true;
    const selected = categoryKey
      ? (categoryKey.split("|") as StoreCategory[])
      : [];
    const selectedModels = modelKey
      ? (modelKey.split("|") as StoreModelId[])
      : [];
    const request = selectedModels.length
      ? storesApi(selected, selectedModels)
      : storesApi(selected);
    void withTimeout(request, 8500)
      .catch(() => null)
      .then((rows) => {
        if (active)
          setState((s) =>
            s.session === session ? { ...s, storeLinks: rows ?? [] } : s,
          );
      });
    return () => {
      active = false;
    };
  }, [storesApi, categoryKey, modelKey, session]);
  useEffect(() => {
    let active = true;
    const loadingRevision = revision.current;
    void loadSettings()
      .then((s) => {
        if (active && loadingRevision === revision.current) applySettings(s);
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
      const result = await ebay(terms, {
        usedParts,
        force: retryE > 0,
        ...(vehicle ? { partCondition: condition } : {}),
        ...(shipToCountry ? { shipToCountry } : {}),
      }).catch((): EbaySearchResult => ({
        kind: "unavailable",
        reason: "network",
      }));
      if (active)
        setState((s) =>
          s.session !== session || s.refinement !== refinement
            ? s
            : {
                ...s,
                base: result,
                partial:
                  vehicle &&
                  !refinement &&
                  alternatePartsQueries(terms).length &&
                  result.kind === "results" &&
                  result.stopExpansion
                    ? true
                    : undefined,
                ebay: usedParts ? usedOffers(result, condition) : result,
              },
        );
    }, 700);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    terms,
    eligible,
    usedParts,
    retryE,
    ebay,
    session,
    refinement,
    vehicle,
    condition,
    shipToCountry,
  ]);
  const base = state.base;
  useEffect(() => {
    if (
      !submitted ||
      !vehicle ||
      refinement ||
      !base ||
      base.kind === "unavailable" ||
      (base.kind === "results" && base.stopExpansion)
    )
      return;
    const queries = alternatePartsQueries(original);
    if (!queries.length) return;
    let active = true;
    async function expandQueries(first: EbaySearchResult) {
      let merged = usedOffers(first, condition);
      let partial = false;
      for (const matchedQuery of queries) {
        const response = await ebay(matchedQuery, {
          usedParts: true,
          partCondition: condition,
          force: false,
          ...(shipToCountry ? { shipToCountry } : {}),
        }).catch((): EbaySearchResult => ({
          kind: "unavailable",
          reason: "network",
        }));
        if (!active) return;
        const next = usedOffers(response, condition);
        if (next.kind === "unavailable") {
          partial = true;
          break;
        }
        if (next.kind === "results") {
          const previous = merged.kind === "results" ? merged.listings : [];
          const seen = new Set(previous.map((row) => row.itemId));
          const extra = next.listings
            .filter((row) => !seen.has(row.itemId))
            .map((row) => ({ ...row, matchedQuery }));
          merged = {
            ...next,
            listings: [...previous, ...extra],
            unavailableMarkets: [
              ...new Set([
                ...(merged.kind === "results"
                  ? (merged.unavailableMarkets ?? [])
                  : []),
                ...(next.unavailableMarkets ?? []),
              ]),
            ],
          };
          const snapshot = merged;
          setState((s) =>
            s.base === first && s.session === session
              ? { ...s, ebay: snapshot }
              : s,
          );
        }
        if (response.kind === "results" && response.stopExpansion) {
          partial = true;
          break;
        }
      }
      setState((s) =>
        s.base === first && s.session === session ? { ...s, partial } : s,
      );
    }
    void expandQueries(base);
    return () => {
      active = false;
    };
  }, [
    submitted,
    vehicle,
    refinement,
    base,
    original,
    condition,
    ebay,
    session,
    shipToCountry,
  ]);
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
    loadCache(id);
  }
  function loadCache(id: string) {
    if (
      !catalog.some((p) => p.id === id) ||
      (state.cache[id] && state.cache[id] !== "error")
    )
      return;
    update((s) => ({ ...s, cache: { ...s.cache, [id]: "loading" } }));
    void withTimeout(api.cache(id), 6000)
      .catch(() => null)
      .then((rows) => {
        setNow(Date.now());
        update((s) => ({ ...s, cache: { ...s.cache, [id]: rows ?? "error" } }));
      });
  }
  const compare = submitted && request.priceSensitive && !intent && relevance;
  useEffect(() => {
    if (!compare) return;
    for (const p of catalog.slice(0, 5))
      if (!state.cache[p.id]) loadCache(p.id);
  });
  const text = webQuery(query);
  async function search() {
    if (!text || state.web?.kind === "loading") return;
    update((s) => ({ ...s, web: { kind: "loading" } }));
    const web = await withTimeout(api.web(text), 11000).catch(() => null);
    setNow(Date.now());
    update((s) => ({ ...s, web: web ?? { kind: "unavailable" } }));
  }
  const web = state.web;
  const visible =
    state.ebay && !submitted && condition === "both"
      ? usedOffers(state.ebay)
      : state.ebay;
  const completeErad =
    alternatives.length > 0 && /\bcomplete (?:unit|assembly)\b/i.test(original);
  const listings = visible?.kind === "results" ? visible.listings : [];
  const ebayRows = completeErad
    ? listings.filter((item) => describesEradAssembly(item.title))
    : listings;
  const unavailable = [
    visible?.kind === "unavailable" && "eBay",
    state.rrr?.kind === "unavailable" && "RRR",
  ]
    .filter(Boolean)
    .join(" or ");
  const emptyMessage =
    unavailable || usedParts
      ? {
          title: unavailable
            ? `Could not check ${unavailable}`
            : completeErad
              ? "No complete units identified"
              : "No matching parts found",
          detail: vehicle
            ? "Try the OEM number or open RRR by vehicle. Confirm fitment with the seller."
            : usedParts
              ? "Check the part number or open the marketplace links below."
              : "Try the store links below or retry the search.",
        }
      : undefined;
  const offers = [
    ...(web && "offers" in web ? (web.offers ?? []) : []),
    ...Object.values(state.cache).flatMap((v) => (Array.isArray(v) ? v : [])),
    ...localOffers(watchlist, now),
  ]
    .filter((o) => currentSearchOffer(o, now))
    .sort((a, b) => b.fetchedAt - a.fetchedAt);
  const retail =
    (categoryKey || modelKey) && state.storeLinks
      ? matchingStoreLinks(
          state.storeLinks,
          terms,
          request.priceSensitive &&
            !delivery &&
            !request.deliveredSort &&
            relevance,
          request.stockOnly,
          categories,
          models,
        )
      : [];
  const includesOverBudget =
    budget &&
    retail.some(({ store }) => {
      const price = storePriceRange(store);
      return (
        budgetLabel(
          budget,
          price?.max ?? price?.min ?? null,
          price?.currency ?? "USD",
        ) === "Over budget"
      );
    });
  const allGroups = groupResults({
    catalog,
    offers,
    code,
    ebay: state.lowest
      ? orderEbayOffers(
          ebayRows,
          settings.displayCurrency || "USD",
          convertPrice,
          { destination: shipToCountry },
        )
      : ebayRows,
    rrr: state.rrr?.kind === "results" ? state.rrr.listings : [],
    links: [...retail, ...(web?.kind === "results" ? web.links : [])],
  });
  const filterOptions = searchFilterOptions(allGroups);
  const groups = filterSearchGroups(allGroups, filters, {
    home,
    costs: state.costs,
  });
  const activeFilterCount = activeSearchFilterCount(filters);
  const filteredEmpty =
    activeFilterCount > 0 && allGroups.length > 0 && !groups.length && !unavailable
      ? {
          title: "No results match these filters",
          detail: "Clear filters or widen the price range.",
        }
      : undefined;
  const conflict = (!!delivery || request.deliveredSort) && !home.shipToCountry;
  if (compare && !conflict) {
    const amounts = new Map<string, number>();
    for (const g of groups)
      if (g.kind === "catalog") {
        const best = compareSearchOffers(g.offers, home, now)[0];
        amounts.set(
          g.id,
          (home.shipToCountry ? best?.total : best?.item) ?? Infinity,
        );
      }
    groups.sort(
      (a, b) =>
        (amounts.get(a.id) ?? Infinity) - (amounts.get(b.id) ?? Infinity),
    );
  }
  const stores = eligible
    ? [
        {
          label: "Search eBay",
          url: usedParts
            ? usedPartsUrl(terms, condition)
            : `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(terms)}`,
        },
        ...regionalSearchLinks(terms, usedParts, condition),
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
    ebay: visible,
    deliveryRequested: !!delivery || request.deliveredSort,
    retailNotice:
      retail.length && budget
        ? [
            `Budget: ${budget}.`,
            includesOverBudget && "Includes items over budget.",
            delivery && `Check delivery: ${delivery}.`,
          ]
            .filter(Boolean)
            .join(" ")
        : undefined,
    emptyMessage: filteredEmpty ?? emptyMessage,
    filters,
    updateFilters,
    clearFilters,
    activeFilterCount,
    filterOptions,
    preferences: settings,
    setPreferences,
    setSellerQuote,
    condition,
    compare: compare && !conflict && catalog.length > 0,
    comparisonMessage: home.shipToCountry
      ? `Sorting by available delivery estimates to ${home.shipToCountry}${home.requestedVia ? ` via ${home.requestedVia}` : ""}. Missing estimates appear last.`
      : "Sorting by available item prices before shipping. Missing prices appear last.",
    groups,
    storeOptions: api.storeOptions,
    home,
    routeMissing:
      !!home.requestedVia &&
      !!home.shipToCountry &&
      (!home.viaCode ||
        !home.forwardersByDestination?.[home.shipToCountry]?.some(
          (f) => f.country === home.viaCode,
        )),
    budget,
    intent,
    terms,
    original,
    alternatives,
    stores,
    refine: (value: string) => {
      update((s) => ({
        ...s,
        refinement: value,
        base: undefined,
        partial: undefined,
        ebay: undefined,
        retryE: 0,
      }));
    },
    eligible,
    code,
    expand,
    search,
    text,
    webMessage: web ? webStatus[web.kind] : null,
    fallbacks:
      text && (web || (submitted && !groups.length && !!visible))
        ? webFallbacks(text)
        : [],
    destinationConflict: conflict,
    loading:
      ((!!categoryKey || !!modelKey) && !!storesApi && !state.storeLinks) ||
      (submitted &&
        !refinement &&
        alternatives.length > 0 &&
        base?.kind !== "unavailable" &&
        state.partial === undefined) ||
      (eligible && !state.ebay) ||
      (!!code && !state.rrr) ||
      web?.kind === "loading",
    quote: (id: string, value: string) =>
      update((s) => ({
        ...s,
        costs: { ...s.costs, [rrrCostKey(id, home.shipToCountry)]: value },
      })),
    retryEbay: () =>
      update((s) => ({
        ...s,
        base: undefined,
        partial: undefined,
        ebay: undefined,
        retryE: s.retryE + 1,
      })),
    retryRrr: () =>
      update((s) => ({ ...s, rrr: undefined, retryR: s.retryR + 1 })),
    togglePrice: () => update((s) => ({ ...s, lowest: !s.lowest })),
  };
}
export type GroupedSearch = ReturnType<typeof useGroupedSearch>;
