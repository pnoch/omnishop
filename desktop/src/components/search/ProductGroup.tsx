import { useState, type ReactNode } from "react";
import type { StoreAction } from "@/components/search/use-store-action";
import type {
  GroupedSearch,
  SearchApi,
} from "../../../../hooks/use-grouped-search";
import type { ProductGroup } from "../../../../lib/grouped-search";
import {
  ebayOfferSummary,
  groupSummary,
} from "../../../../lib/group-summary";
import {
  formatWeightKg,
  storeQuoteTarget,
  storeSummary,
  storeVariantWeightKg,
  webPrice,
} from "../../../../lib/search-offers";
import { parseAmount } from "../../../../lib/delivery-routes";
import { storeVariantLink } from "../../../../lib/store-product";
import {
  storeIdentity,
  storeSearchParams,
} from "../../../../shared/store-search";
import { formatPrice } from "@shared/currency";
import {
  storePriceRange,
  type StoreOptions,
  type StoreVariant,
  type WebLink,
} from "../../../../shared/web-discovery";
import { buildMarketplaceProduct } from "../../../../lib/marketplace";
import { parseMarketplaceUrl } from "../../../../shared/marketplace-url";
import { matchesPartCode } from "../../../../shared/search-match";
import type { EbaySearchListing } from "../../../../shared/ebay-search";
import { rrrCostKey, type RrrSearchListing } from "../../../../shared/rrr-search";
import { storage } from "../../storage";
import { createTRPCClient } from "../../lib/trpc";
import { externalLinkHandler } from "../../lib/open-external";
import { useComparisonOptional } from "@/components/compare/comparison-context";
import {
  comparisonItemFromGroup,
  comparisonItemFromStore,
  comparisonItemIdForStore,
} from "../../../../lib/product-comparison";

export const desktopSearch: SearchApi = {
  settings: () => storage.getSettings(),
  updateSettings: (patch) => storage.updateSettings(patch),
  cache: async (productId) =>
    createTRPCClient().products.cachedOffers.query({ productId }),
  web: async (query) => createTRPCClient().products.searchWeb.mutate({ query }),
  stores: async (categories, models) => {
    const params = storeSearchParams(categories, models ?? []);
    if (!params) return [];
    return createTRPCClient().products.searchStores.query(params);
  },
  storeOptions: async (modelNumber, url) =>
    createTRPCClient().products.storeOptions.query({
      modelNumber,
      ...(url ? { url } : {}),
    }),
  ebay: async (query, options) =>
    createTRPCClient().products.searchEbay.query({ query, ...options }),
  rrr: async (partNumber, options) =>
    createTRPCClient().products.searchRrr.query({ partNumber, ...options }),
};
const button =
  "rounded-full border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm";
export function Link({ url, children }: { url: string; children: ReactNode }) {
  return (
    <a
      href={url}
      onClick={externalLinkHandler(url)}
      className="underline break-words"
    >
      {children} ↗
    </a>
  );
}
export function Tools({ s, edit }: { s: GroupedSearch; edit: () => void }) {
  return (
    <div className="space-y-2 text-sm">
      {s.intent && (
        <>
          <button className={button} onClick={edit}>
            {s.original} · Edit search
          </button>
          <p>Fitment unverified. Check the OEM number with the seller.</p>
          {s.alternatives.map((q) => (
            <button
              key={q}
              className={button}
              onClick={() => s.refine(q === s.terms ? "" : q)}
            >
              {q === s.terms ? "Restore original eBay search" : `Try ${q}`}
            </button>
          ))}
          {s.intent.mode === "vehicle" && (
            <>
              <p>
                RRR live search accepts exact OEM part numbers. To browse by
                vehicle, choose the year, make and model on RRR, then confirm
                fitment with the dismantler.
              </p>
              <Link url="https://rrr.lt/en">Open RRR by vehicle</Link>
            </>
          )}
        </>
      )}
      {s.compare && <p>{s.comparisonMessage}</p>}
      {s.partial && (
        <button onClick={s.retryEbay}>
          Some alternate searches were unavailable. Retry eBay
        </button>
      )}
      {s.routeMissing && (
        <p>
          No saved forwarding route via {s.home.requestedVia}. Check Settings.
        </p>
      )}
      {s.destinationConflict && (
        <p>Check the destination in Settings. Delivered ranking is off.</p>
      )}
      {s.text &&
        (!s.webMessage ? (
          <button className={button} onClick={() => void s.search()}>
            Search the web with Brave
          </button>
        ) : (
          <p role="status">{s.webMessage}</p>
        ))}
      <div className="flex flex-wrap gap-3">
        {s.fallbacks.map((l) => (
          <Link key={l.url} url={l.url}>
            {l.title}
          </Link>
        ))}
        {s.loading && <span>Checking offers…</span>}
        {s.ebay?.kind === "unavailable" && (
          <button onClick={s.retryEbay}>eBay unavailable · Retry</button>
        )}
        {s.rrr?.kind === "unavailable" && (
          <button onClick={s.retryRrr}>RRR unavailable · Retry</button>
        )}
        {s.ebay?.kind === "results" && (
          <>
            {!!s.ebay.unavailableMarkets?.length && (
              <span>Unavailable: {s.ebay.unavailableMarkets.join(", ")}</span>
            )}
            <button className={button} onClick={s.togglePrice}>
              {s.lowest
                ? "Restore eBay order"
                : s.home.shipToCountry
                  ? "Sort eBay by delivered total"
                  : "Sort eBay by item price"}
            </button>
            <span>
              {s.home.shipToCountry
                ? `eBay shipping estimates are requested for ${s.home.shipToCountry}. Confirm seller shipping and import charges before tracking.`
                : "eBay shipping estimates may be for the marketplace country. Choose a destination to compare delivered totals."}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function Review({
  item,
  partSearch,
  onAdded,
}: {
  item: EbaySearchListing | RrrSearchListing;
  partSearch?: string;
  onAdded: () => void;
}) {
  const [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const rrr = "source" in item;
  const currency = rrr ? "EUR" : "USD";
  async function save(data: FormData) {
    if (busy) return;
    setBusy(true);
    try {
      const parsed = parseMarketplaceUrl(item.url);
      if (
        parsed.kind !== "product" ||
        parsed.identity.platform !== (rrr ? "rrr" : "ebay") ||
        parsed.identity.itemId !== item.itemId
      )
        throw Error("Invalid listing");
      const product = buildMarketplaceProduct({
        identity: parsed.identity,
        name: item.title,
        partSearch,
        variant: partSearch
          ? `${item.condition ?? "Condition unknown"} · ${partSearch}`
          : (item.condition ?? ""),
        seller: String(data.get("seller") ?? ""),
        price: String(data.get("price") ?? ""),
      });
      if (await storage.addToWatchlist(product)) onAdded();
      else setMessage("Already tracked");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save listing");
    } finally {
      setBusy(false);
    }
  }
  return review ? (
    <form
      className="flex flex-wrap gap-3 items-end"
      onSubmit={(e) => {
        e.preventDefault();
        void save(new FormData(e.currentTarget));
      }}
    >
      <label>
        Seller
        <input
          aria-label="Seller"
          className="block border rounded p-2 bg-transparent"
          name="seller"
          required
          defaultValue={item.seller ?? ""}
        />
      </label>
      <label>
        Confirm price ({currency})
        <input
          aria-label={`Confirm price (${currency})`}
          className="block border rounded p-2 bg-transparent"
          name="price"
          required
          defaultValue={item.currency === currency ? (item.price ?? "") : ""}
        />
      </label>
      <button disabled={busy} className={button}>
        Add to watchlist
      </button>
      <span role="status">{message}</span>
    </form>
  ) : (
    <button className={button} onClick={() => setReview(true)}>
      {rrr ? "Review RRR listing" : "Review listing"}
    </button>
  );
}

function StoreOfferCard({
  item,
  s,
  storeAction,
}: {
  item: WebLink;
  s: GroupedSearch;
  storeAction: StoreAction;
}) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<StoreOptions | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [variantId, setVariantId] = useState<string>();
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteDraft, setQuoteDraft] = useState<{
    key: string;
    value: string;
  } | null>(null);
  const [quoteStatus, setQuoteStatus] = useState<{
    key: string;
    text: string;
  } | null>(null);
  const [quoteSaving, setQuoteSaving] = useState(false);
  const comparison = useComparisonOptional();
  const { store, title, host } = item;
  const identity =
    store?.trackingKey ? storeIdentity(store.trackingKey) : undefined;
  const canChoose =
    !!identity && !identity.variantId && !!s.storeOptions && !!store?.trackingKey;
  const variant: StoreVariant | undefined = options?.variants.find(
    (row) => row.id === variantId,
  );
  const active =
    variant && options ? storeVariantLink(item, variant, options.fetchedAt) : null;
  const shown = active ?? item;
  const activeStore = shown.store!;
  const action = storeAction(shown);
  const quoteTarget = storeQuoteTarget(activeStore, s.home);
  const quoteKey = quoteTarget
    ? `${quoteTarget.productId}|${quoteTarget.countryCode}|${quoteTarget.currency}`
    : "";
  const quoteValue =
    quoteDraft?.key === quoteKey ? quoteDraft.value : quoteTarget?.quote ?? "";
  const quoteStatusText =
    quoteStatus?.key === quoteKey ? quoteStatus.text : "";
  const { price, detail, shippingState, shippingLabel } = storeSummary(
    activeStore,
    s.budget,
    s.deliveryRequested,
    s.home,
  );
  const compareId = comparisonItemIdForStore(shown);
  const compared =
    !!comparison && !!compareId && comparison.selectedIds.has(compareId);
  const weightKg = storeVariantWeightKg(options, variantId);
  const variantWeights = (options?.variants ?? [])
    .map((row) => row.weightKg)
    .filter((weight): weight is number => !!weight && weight > 0);
  const weightNote =
    weightKg !== undefined
      ? `Seller weight: ${formatWeightKg(weightKg)} kg. Saved with this quote when parcel weight is empty.`
      : options
        ? variantWeights.length > 0
          ? "Seller weight varies by variant. Choose a variant to save its weight with the quote."
          : "Seller weight unavailable in product data."
        : loading
          ? "Checking seller weight…"
          : "";
  async function saveQuote() {
    if (!quoteTarget) return;
    const value = quoteValue.trim();
    if (value && parseAmount(value) === null) {
      setQuoteStatus({
        key: quoteKey,
        text: "Enter a shipping amount or leave blank.",
      });
      return;
    }
    if (value === quoteTarget.quote.trim()) {
      setQuoteDraft(null);
      setQuoteOpen(false);
      return;
    }
    setQuoteSaving(true);
    setQuoteStatus({ key: quoteKey, text: "Saving…" });
    try {
      await s.setSellerQuote(
        quoteTarget.productId,
        quoteTarget.distributorId,
        value,
        weightKg,
      );
      setQuoteDraft(null);
      setQuoteStatus(null);
      setQuoteOpen(false);
    } catch {
      setQuoteStatus({
        key: quoteKey,
        text: "Could not save quote. Try again.",
      });
    } finally {
      setQuoteSaving(false);
    }
  }
  async function loadOptions(reportError: boolean) {
    if (options) return options;
    if (loading) return null;
    setLoading(true);
    if (reportError) setError("");
    const result = await s.storeOptions?.(store!.trackingKey!, item.url);
    setLoading(false);
    if (!result || !result.variants.length) {
      if (reportError) setError("Variants are unavailable. Open the seller page.");
      return null;
    }
    setOptions(result);
    if (reportError && result.variants.length === 1)
      setVariantId(result.variants[0].id);
    return result;
  }
  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    await loadOptions(true);
  }
  return (
    <article className="col-span-full min-w-0 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 space-y-2 text-sm break-words">
      <div className="flex items-center gap-4">
        {store?.image && (
          <img
            src={store.image}
            alt=""
            referrerPolicy="no-referrer"
            loading="lazy"
            className="size-24 rounded-xl object-contain"
          />
        )}
        <div className="min-w-0 space-y-1">
          <Link url={shown.url}>{title}</Link>
          <p className="font-bold text-lg">{price}</p>
          {shippingState !== "unknown" && (
            <p className="font-semibold">{shippingLabel}</p>
          )}
          <p>
            {host} · {detail}
          </p>
          {quoteTarget && (
            <div className="space-y-2 pt-1">
              <button
                type="button"
                className={button}
                aria-expanded={quoteOpen}
                aria-label={`${quoteTarget.quote ? "Edit" : "Add"} shipping quote for ${title} to ${quoteTarget.countryCode}`}
                onClick={() => {
                  const next = !quoteOpen;
                  setQuoteOpen(next);
                  setQuoteStatus(null);
                  if (
                    next &&
                    !options &&
                    !loading &&
                    s.storeOptions &&
                    store?.trackingKey
                  )
                    void loadOptions(false);
                }}
              >
                {quoteTarget.quote
                  ? `Shipping quote: ${quoteTarget.quote} ${quoteTarget.currency} · Edit`
                  : `Add shipping quote to ${quoteTarget.countryCode}`}
              </button>
              {quoteOpen && (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1">
                    Seller shipping to {quoteTarget.countryCode} (
                    {quoteTarget.currency}). Leave blank for unknown, use 0 for
                    free.
                    {weightNote !== "" && (
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {weightNote}
                      </span>
                    )}
                    <input
                      className="border rounded p-2 bg-transparent w-40"
                      aria-label={`Seller shipping for ${host} to ${quoteTarget.countryCode}`}
                      inputMode="decimal"
                      placeholder={`Shipping (${quoteTarget.currency})`}
                      value={quoteValue}
                      onChange={(event) =>
                        setQuoteDraft({ key: quoteKey, value: event.target.value })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className={button}
                    disabled={quoteSaving}
                    aria-label={`Save shipping quote for ${title} to ${quoteTarget.countryCode}`}
                    onClick={() => void saveQuote()}
                  >
                    {quoteSaving ? "Saving…" : "Save quote"}
                  </button>
                  {quoteStatusText && (
                    <span
                      role={
                        quoteStatusText.startsWith("Could not")
                          ? "alert"
                          : "status"
                      }
                    >
                      {quoteStatusText}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
          {action && (
            <button
              className={button}
              aria-label={action.label}
              disabled={action.disabled}
              onClick={action.onPress}
            >
              {action.text}
            </button>
          )}
          {action?.error && <p role="alert">{action.error}</p>}
          {comparison && (
            <button
              type="button"
              className={button}
              aria-label={
                compared
                  ? `Remove ${title} from comparison`
                  : `Compare ${title}`
              }
              onClick={() => {
                const item = comparisonItemFromStore(shown, {
                  home: s.home,
                  budget: s.budget,
                  costs: s.costs,
                });
                if (item) void comparison.toggle(item);
              }}
            >
              {compared ? "Remove from compare" : "Compare"}
            </button>
          )}
        </div>
      </div>
      {canChoose && (
        <div className="space-y-2">
          <button
            className={button}
            aria-expanded={open}
            aria-label={
              open
                ? `Hide variants for ${title}`
                : `Choose variant for ${title}`
            }
            onClick={() => void toggle()}
          >
            {open ? "Hide variants" : "Choose variant"}
          </button>
          {!open && variant && (
            <p>
              Exact variant: {variant.title}
              {variant.sku ? ` · ${variant.sku}` : ""}
            </p>
          )}
          {open && (
            <div className="space-y-2">
              {loading && <p>Loading variants…</p>}
              {error && <p role="alert">{error}</p>}
              {options?.variants.map((row) => {
                const selected = row.id === variantId;
                const currency =
                  row.currency ??
                  options.currency ??
                  storePriceRange(store)?.currency ??
                  "USD";
                return (
                  <button
                    key={row.id}
                    aria-pressed={selected}
                    aria-label={`${selected ? "Selected variant" : "Select variant"} ${row.title}, ${formatPrice(row.price, currency)} ${currency}, ${row.available ? "in stock" : "sold out"}`}
                    onClick={() => setVariantId(row.id)}
                    className={`block w-full min-w-0 rounded-lg border px-3 py-2 text-left ${
                      selected
                        ? "border-blue-600 dark:border-blue-400"
                        : "border-gray-200 dark:border-gray-700"
                    }`}
                  >
                    <span className="block font-medium break-words">
                      {row.title}
                      {row.sku ? ` · ${row.sku}` : ""}
                    </span>
                    <span className="block text-xs text-gray-500 dark:text-gray-400">
                      {formatPrice(row.price, currency)} {currency} ·{" "}
                      {row.available ? "In stock" : "Sold out"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function GroupCard({
  storeAction,
  g,
  s,
  onAdded,
}: {
  g: Exclude<ProductGroup, { kind: "catalog" }>;
  storeAction: StoreAction;
  s: GroupedSearch;
  onAdded: () => void;
}) {
  const comparison = useComparisonOptional();
  const compared =
    !!comparison && comparison.selectedIds.has(g.id);
  const box =
    "col-span-full min-w-0 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 space-y-2 text-sm break-words";
  if (g.kind === "link" && g.item.store) {
    return <StoreOfferCard item={g.item} s={s} storeAction={storeAction} />;
  }
  if (g.kind === "link")
    return (
      <article className={box}>
        <Link url={g.item.url}>{g.item.title}</Link>
        <p>
          {g.item.host} · {webPrice(g.item) || "Unverified web result"}
        </p>
      </article>
    );
  if (g.kind === "ebay") {
    const i = g.item;
    const offer = ebayOfferSummary(i, s.home, s.budget);
    return (
      <article className={box}>
        <p>
          eBay {i.market} ·{" "}
          {s.code && matchesPartCode(s.code, i.title)
            ? "OEM code in title"
            : "Possible match"}
        </p>
        {i.matchedQuery && <p>Matched: {i.matchedQuery}</p>}
        <Link url={i.regionalUrl ?? i.url}>{i.title}</Link>
        <p>{offer.item} before shipping</p>
        <p>{offer.shipping}</p>
        {offer.delivered !== "" && <p>{offer.delivered}</p>}
        <p>
          {[i.condition, i.seller, i.country, offer.budgetStatus]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <Review
          item={i}
          partSearch={s.intent ? (i.matchedQuery ?? s.terms) : undefined}
          onAdded={onAdded}
        />
        {comparison && (
          <button
            type="button"
            className={button}
            aria-label={
              compared ? `Remove ${i.title} from comparison` : `Compare ${i.title}`
            }
            onClick={() => {
              const item = comparisonItemFromGroup(g, {
                home: s.home,
                budget: s.budget,
                costs: s.costs,
                code: s.code,
              });
              if (item) void comparison.toggle(item);
            }}
          >
            {compared ? "Remove from compare" : "Compare"}
          </button>
        )}
      </article>
    );
  }
  const info = groupSummary(g, s);
  if (info.kind !== "parts") return null;
  const open = !!s.expanded[g.id];
  const title = g.code || info.title;
  return (
    <article className={box}>
      <p>
        <strong>{title}</strong> · {g.make || "Make unconfirmed"}
      </p>
      {info.summary && <p>{info.summary}</p>}
      <button
        className={button}
        aria-expanded={open}
        aria-label={`${open ? "Hide" : "Compare"} offers for ${title}`}
        onClick={() => s.expand(g.id)}
      >
        {open ? "Hide offers" : "Compare offers"}
      </button>
      {comparison && (
        <button
          type="button"
          className={button}
          aria-label={
            compared ? `Remove ${title} from comparison` : `Compare ${title}`
          }
          onClick={() => {
            const item = comparisonItemFromGroup(g, {
              home: s.home,
              budget: s.budget,
              costs: s.costs,
              code: s.code,
            });
            if (item) void comparison.toggle(item);
          }}
        >
          {compared ? "Remove from compare" : "Compare"}
        </button>
      )}
      <div hidden={!open} className="space-y-3">
        {info.rows.map(({ item, price, detail }) => (
          <div className="border-t pt-2 space-y-2" key={item.itemId}>
            <Link url={item.url}>{item.title}</Link>
            <p>
              {price} · {detail}
            </p>
            <label className="block">
              Shipping, forwarding and import charges (EUR){" "}
              <input
                className="border rounded p-2 bg-transparent"
                aria-label={`Delivery charges for ${item.title}`}
                value={
                  s.costs[rrrCostKey(item.itemId, s.home.shipToCountry)] ?? ""
                }
                onChange={(e) => s.quote(item.itemId, e.target.value)}
              />
            </label>
            <Review
              item={item}
              partSearch={item.partNumber ?? s.terms}
              onAdded={onAdded}
            />
          </div>
        ))}
      </div>
    </article>
  );
}
