import { useState } from "react";
import { Image, Pressable, Text, TextInput, View } from "react-native";
import { useColors } from "@/hooks/use-colors";
import type { GroupedSearch } from "@/hooks/use-grouped-search";
import type { ProductGroup } from "@/lib/grouped-search";
import { ebayOfferSummary, groupSummary } from "@/lib/group-summary";
import {
  formatWeightKg,
  storeQuoteTarget,
  storeSummary,
  storeVariantWeightKg,
  webPrice,
} from "@/lib/search-offers";
import { parseAmount } from "@/lib/delivery-routes";
import { openListingUrl } from "@/lib/listing-utils";
import { storeVariantLink } from "@/lib/store-product";
import { storeIdentity } from "@/shared/store-search";
import { matchesPartCode } from "@/shared/search-match";
import { formatPrice } from "@shared/currency";
import type { EbaySearchListing } from "@/shared/ebay-search";
import {
  storePriceRange,
  type StoreOptions,
  type StoreVariant,
  type WebLink,
} from "@/shared/web-discovery";
import { rrrCostKey, type RrrSearchListing } from "@/shared/rrr-search";
import type { StoreAction } from "./use-store-action";
import { useComparisonOptional } from "@/components/compare/comparison-context";
import {
  comparisonItemFromGroup,
  comparisonItemFromStore,
  comparisonItemIdForGroup,
  comparisonItemIdForStore,
} from "@/lib/product-comparison";

function Action({
  label,
  text = label,
  onPress,
  url,
  expanded,
  disabled,
}: {
  label: string;
  text?: string;
  onPress?: () => void;
  url?: string;
  expanded?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole={url ? "link" : "button"}
      accessibilityState={{ expanded, disabled }}
      disabled={disabled}
      accessibilityLabel={label}
      onPress={url ? () => void openListingUrl(url) : onPress}
      style={{ minHeight: 44, justifyContent: "center", maxWidth: "100%" }}
    >
      <Text style={{ fontWeight: "600", color: c.primaryText }}>
        {text}
        {url && <Text> ↗</Text>}
      </Text>
    </Pressable>
  );
}
export function SearchTools({
  search: s,
  edit,
}: {
  search: GroupedSearch;
  edit: () => void;
}) {
  const c = useColors();
  if (!s.query.trim()) return null;
  return (
    <View style={{ marginHorizontal: 16 }}>
      {s.intent && (
        <>
          <Action label={`${s.original} · Edit search`} onPress={edit} />
          <Text style={{ color: c.muted }}>
            Fitment unverified. Check the OEM number with the seller.
          </Text>
          {s.alternatives.map((q) => (
            <Action
              key={q}
              label={`Search for ${q}`}
              text={q === s.terms ? "Restore original eBay search" : `Try ${q}`}
              onPress={() => s.refine(q === s.terms ? "" : q)}
            />
          ))}
          {s.intent.mode === "vehicle" && (
            <>
              <Text style={{ color: c.muted }}>
                RRR live search accepts exact OEM part numbers. To browse by
                vehicle, choose the year, make and model on RRR, then confirm
                fitment with the dismantler.
              </Text>
              <Action
                label="Open RRR by vehicle"
                text="Open RRR by vehicle"
                url="https://rrr.lt/en"
              />
            </>
          )}
        </>
      )}
      {s.compare && (
        <Text style={{ color: c.muted }}>{s.comparisonMessage}</Text>
      )}
      {s.partial && (
        <Action
          label="Some alternate searches were unavailable. Retry eBay"
          onPress={s.retryEbay}
        />
      )}
      {s.routeMissing && (
        <Text style={{ color: c.muted }}>
          No saved forwarding route via {s.home.requestedVia}. Check Settings.
        </Text>
      )}
      {s.destinationConflict && (
        <Text style={{ color: c.muted }}>
          Check the destination in Settings. Delivered ranking is off.
        </Text>
      )}
      {!!s.webMessage && (
        <Text accessibilityLiveRegion="polite" style={{ color: c.muted }}>
          {s.webMessage}
        </Text>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14 }}>
        {s.fallbacks.map((l) => (
          <Action
            key={l.url}
            label={`Open ${l.title}`}
            text={l.title}
            url={l.url}
          />
        ))}
      </View>
      {s.code && <Text style={{ color: c.foreground }}>RRR used parts</Text>}
      {s.loading && <Text style={{ color: c.muted }}>Checking offers…</Text>}
      {s.ebay?.kind === "unavailable" && (
        <Action
          label="Retry eBay search"
          text={`eBay ${s.ebay.reason === "blocked" ? "blocked" : "unavailable"} · Retry`}
          onPress={s.retryEbay}
        />
      )}
      {s.rrr?.kind === "unavailable" && (
        <Action
          label="Retry RRR search"
          text={`RRR ${s.rrr.reason === "blocked" ? "blocked" : "unavailable"} · Retry`}
          onPress={s.retryRrr}
        />
      )}
      {s.ebay?.kind === "results" && (
        <>
          {!!s.ebay.unavailableMarkets?.length && (
            <Text style={{ color: c.muted }}>
              Unavailable eBay markets: {s.ebay.unavailableMarkets.join(", ")}
            </Text>
          )}
          <Text style={{ color: c.muted }}>
            {s.home.shipToCountry
              ? `eBay shipping estimates are requested for ${s.home.shipToCountry}. Confirm seller shipping and import charges before tracking.`
              : "eBay shipping estimates may be for the marketplace country. Choose a destination to compare delivered totals."}
          </Text>
        </>
      )}
    </View>
  );
}
export function StoreLinks({ search }: { search: GroupedSearch }) {
  return (
    <View
      style={{
        marginHorizontal: 16,
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: 16,
      }}
    >
      {search.stores.map((l) => (
        <Action key={l.url} label={l.label} url={l.url} />
      ))}
    </View>
  );
}
function StoreLinkCard({
  item,
  search,
  storeAction,
}: {
  item: WebLink;
  search: GroupedSearch;
  storeAction: StoreAction;
}) {
  const c = useColors();
  const comparison = useComparisonOptional();
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<StoreOptions | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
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
  const { store, title, host } = item;
  const identity =
    store?.trackingKey ? storeIdentity(store.trackingKey) : undefined;
  const canChoose =
    !!identity &&
    !identity.variantId &&
    !!search.storeOptions &&
    !!store?.trackingKey;
  const variant: StoreVariant | undefined = options?.variants.find(
    (row) => row.id === variantId,
  );
  const active =
    variant && options ? storeVariantLink(item, variant, options.fetchedAt) : null;
  const shown = active ?? item;
  const activeStore = shown.store!;
  const action = storeAction(shown);
  const quoteTarget = storeQuoteTarget(activeStore, search.home);
  const quoteKey = quoteTarget
    ? `${quoteTarget.productId}|${quoteTarget.countryCode}|${quoteTarget.currency}`
    : "";
  const quoteValue =
    quoteDraft?.key === quoteKey ? quoteDraft.value : quoteTarget?.quote ?? "";
  const quoteStatusText =
    quoteStatus?.key === quoteKey ? quoteStatus.text : "";
  const { price, detail, shippingState, shippingLabel } = storeSummary(
    activeStore,
    search.budget,
    search.deliveryRequested,
    search.home,
  );
  const compareId = comparisonItemIdForStore(shown);
  const compared = !!comparison && !!compareId && comparison.selectedIds.has(compareId);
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
      await search.setSellerQuote(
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
    if (reportError) setError(undefined);
    const result = await search.storeOptions?.(store!.trackingKey!, item.url);
    setLoading(false);
    if (!result || !result.variants.length) {
      if (reportError)
        setError("Variants are unavailable. Open the seller page.");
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
  const muted = { color: c.muted, fontSize: 13 };
  return (
    <View
      style={{
        backgroundColor: c.surface,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: 14,
        padding: 12,
        marginBottom: 10,
        gap: 4,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {store?.image && (
          <Image
            source={{ uri: store.image }}
            resizeMode="contain"
            style={{ width: 72, height: 72, borderRadius: 10 }}
          />
        )}
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Action label={`${title}, ${host}`} text={title} url={shown.url} />
          <Text
            style={{ color: c.foreground, fontSize: 17, fontWeight: "700" }}
          >
            {price}
          </Text>
          {shippingState !== "unknown" && (
            <Text
              style={{ color: c.foreground, fontSize: 13, fontWeight: "600" }}
            >
              {shippingLabel}
            </Text>
          )}
          <Text style={muted}>
            {host} · {detail}
          </Text>
          {quoteTarget && (
            <View style={{ marginTop: 4, gap: 6 }}>
              <Action
                label={`${quoteTarget.quote ? "Edit" : "Add"} shipping quote for ${title} to ${quoteTarget.countryCode}`}
                text={
                  quoteTarget.quote
                    ? `Shipping quote: ${quoteTarget.quote} ${quoteTarget.currency} · Edit`
                    : `Add shipping quote to ${quoteTarget.countryCode}`
                }
                expanded={quoteOpen}
                onPress={() => {
                  const next = !quoteOpen;
                  setQuoteOpen(next);
                  setQuoteStatus(null);
                  if (
                    next &&
                    !options &&
                    !loading &&
                    search.storeOptions &&
                    store?.trackingKey
                  )
                    void loadOptions(false);
                }}
              />
              {quoteOpen && (
                <View style={{ gap: 4 }}>
                  <Text style={muted}>
                    Seller shipping to {quoteTarget.countryCode} (
                    {quoteTarget.currency}). Leave blank for unknown, use 0 for
                    free.
                  </Text>
                  {weightNote !== "" && (
                    <Text style={muted}>{weightNote}</Text>
                  )}
                  <TextInput
                    accessibilityLabel={`Seller shipping for ${host} to ${quoteTarget.countryCode}`}
                    value={quoteValue}
                    onChangeText={(value) =>
                      setQuoteDraft({ key: quoteKey, value })
                    }
                    placeholder={`Shipping (${quoteTarget.currency})`}
                    placeholderTextColor={c.muted}
                    keyboardType="decimal-pad"
                    style={{
                      minHeight: 44,
                      borderWidth: 1,
                      borderColor: c.border,
                      borderRadius: 8,
                      paddingHorizontal: 10,
                      color: c.foreground,
                    }}
                  />
                  {quoteStatusText && (
                    <Text
                      accessibilityLiveRegion="polite"
                      style={{
                        color: quoteStatusText.startsWith("Could not")
                          ? c.error
                          : c.muted,
                        fontSize: 13,
                      }}
                    >
                      {quoteStatusText}
                    </Text>
                  )}
                  <Action
                    label={`Save shipping quote for ${title} to ${quoteTarget.countryCode}`}
                    text={quoteSaving ? "Saving…" : "Save quote"}
                    disabled={quoteSaving}
                    onPress={() => void saveQuote()}
                  />
                </View>
              )}
            </View>
          )}
          {action && <Action {...action} />}
          {action?.error && (
            <Text accessibilityRole="alert" style={{ color: c.error }}>
              {action.error}
            </Text>
          )}
          {comparison && (
            <Action
              label={
                compared
                  ? `Remove ${title} from comparison`
                  : `Compare ${title}`
              }
              text={compared ? "Remove from compare" : "Compare"}
              onPress={() => {
                const item = comparisonItemFromStore(shown, {
                  home: search.home,
                  budget: search.budget,
                  costs: search.costs,
                });
                if (item) void comparison.toggle(item);
              }}
            />
          )}
        </View>
      </View>
      {canChoose && (
        <>
          <Action
            label={
              open
                ? `Hide variants for ${title}`
                : `Choose variant for ${title}`
            }
            text={open ? "Hide variants" : "Choose variant"}
            expanded={open}
            onPress={() => void toggle()}
          />
          {!open && variant && (
            <Text style={muted}>
              Exact variant: {variant.title}
              {variant.sku ? ` · ${variant.sku}` : ""}
            </Text>
          )}
          {open && (
            <View style={{ gap: 6, marginTop: 4 }}>
              {loading && <Text style={muted}>Loading variants…</Text>}
              {error && (
                <Text accessibilityRole="alert" style={{ color: c.error }}>
                  {error}
                </Text>
              )}
              {options?.variants.map((row) => {
                const selected = row.id === variantId;
                const currency =
                  row.currency ??
                  options.currency ??
                  storePriceRange(store)?.currency ??
                  "USD";
                return (
                  <Pressable
                    key={row.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected, disabled: loading }}
                    accessibilityLabel={`${selected ? "Selected variant" : "Select variant"} ${row.title}, ${formatPrice(row.price, currency)} ${currency}, ${row.available ? "in stock" : "sold out"}`}
                    onPress={() => setVariantId(row.id)}
                    style={{
                      minHeight: 44,
                      minWidth: 0,
                      justifyContent: "center",
                      borderWidth: 1,
                      borderColor: selected ? c.primary : c.border,
                      backgroundColor: selected ? c.background : c.surface,
                      borderRadius: 8,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                    }}
                  >
                    <Text
                      style={{
                        color: c.foreground,
                        fontWeight: selected ? "700" : "500",
                      }}
                    >
                      {row.title}
                      {row.sku ? ` · ${row.sku}` : ""}
                    </Text>
                    <Text style={muted}>
                      {formatPrice(row.price, currency)} {currency} ·{" "}
                      {row.available ? "In stock" : "Sold out"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      )}
    </View>
  );
}

export function ProductGroupRow({
  storeAction,
  group: g,
  search: s,
  trackEbay,
  trackRrr,
}: {
  group: ProductGroup;
  storeAction: StoreAction;
  search: GroupedSearch;
  trackEbay: (i: EbaySearchListing) => void;
  trackRrr: (i: RrrSearchListing) => void;
}) {
  const c = useColors();
  const comparison = useComparisonOptional();
  const compareId = comparisonItemIdForGroup(g);
  const compared = !!comparison && !!compareId && comparison.selectedIds.has(compareId);
  const muted = { color: c.muted, fontSize: 13 };
  const box = {
    backgroundColor: c.surface,
    borderColor: c.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    gap: 4,
  };
  if (g.kind === "link" && g.item.store) {
    return (
      <StoreLinkCard item={g.item} search={s} storeAction={storeAction} />
    );
  }
  if (g.kind === "link")
    return (
      <View style={box}>
        <Action
          label={`${g.item.title}, ${g.item.host}`}
          text={g.item.title}
          url={g.item.url}
        />
        <Text style={muted}>
          {g.item.host} · {webPrice(g.item) || "Unverified web result"}
        </Text>
      </View>
    );
  if (g.kind === "ebay") {
    const i = g.item;
    const offer = ebayOfferSummary(i, s.home, s.budget);
    return (
      <View style={box}>
        <Text style={muted}>
          eBay {i.market} ·{" "}
          {s.code && matchesPartCode(s.code, i.title)
            ? "OEM code in title"
            : "Possible match"}
        </Text>
        {i.matchedQuery && <Text style={muted}>Matched: {i.matchedQuery}</Text>}
        <Action
          label={`Open listing ${i.title}`}
          text={i.title}
          url={i.regionalUrl ?? i.url}
        />
        <Text style={{ color: c.foreground, fontWeight: "600" }}>
          {offer.item} before shipping
        </Text>
        <Text style={muted}>{offer.shipping}</Text>
        {offer.delivered !== "" && (
          <Text style={muted}>{offer.delivered}</Text>
        )}
        <Text style={muted}>
          {[i.condition, i.seller, i.country, offer.budgetStatus]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        <Action
          label={`Track eBay listing ${i.title}`}
          text="Track listing"
          onPress={() =>
            trackEbay(
              s.intent ? { ...i, partSearch: i.matchedQuery ?? s.terms } : i,
            )
          }
        />
        {comparison && (
          <Action
            label={
              compared ? `Remove ${i.title} from comparison` : `Compare ${i.title}`
            }
            text={compared ? "Remove from compare" : "Compare"}
            onPress={() => {
              const item = comparisonItemFromGroup(g, {
                home: s.home,
                budget: s.budget,
                costs: s.costs,
                code: s.code,
              });
              if (item) void comparison.toggle(item);
            }}
          />
        )}
      </View>
    );
  }
  const info = groupSummary(g, s),
    open = !!s.expanded[g.id],
    state = s.cache[g.id];
  const title =
    info.kind === "parts"
      ? info.title
      : g.kind === "catalog"
        ? g.product.modelNumber
        : "";
  return (
    <View style={{ marginBottom: 10 }}>
      <View style={box}>
        {info.kind === "catalog" && (
          <View style={{ gap: 4 }}>
            <Text
              style={{ fontSize: 18, fontWeight: "700", color: c.foreground }}
            >
              Compare sellers · {title}
            </Text>
            <Text style={muted}>
              {info.rows.length} seller{info.rows.length === 1 ? "" : "s"}
            </Text>
          </View>
        )}
        {info.kind === "parts" && (
          <Text style={{ fontWeight: "700", color: c.foreground }}>
            {title}
          </Text>
        )}
        {info.kind === "parts" && !!info.summary && (
          <Text style={{ color: c.foreground }}>{info.summary}</Text>
        )}
        {info.kind === "parts" && (
          <Action
            label={`${open ? "Hide" : "Compare"} offers for ${title}`}
            text={
              open
                ? "Hide offers"
                : g.offers.length
                  ? `Compare ${g.offers.length} offer${g.offers.length === 1 ? "" : "s"}`
                  : "Check distributor prices"
            }
            expanded={open}
            onPress={() => s.expand(g.id)}
          />
        )}
        {comparison && (
          <Action
            label={
              compared ? `Remove ${title} from comparison` : `Compare ${title}`
            }
            text={compared ? "Remove from compare" : "Compare"}
            onPress={() => {
              const item = comparisonItemFromGroup(g, {
                home: s.home,
                budget: s.budget,
                costs: s.costs,
                code: s.code,
              });
              if (item) void comparison.toggle(item);
            }}
          />
        )}
        {open && info.kind === "catalog" && (
          <>
            {state === "loading" ? (
              <Text style={muted}>Checking recent prices…</Text>
            ) : state === "error" ? (
              <Text style={muted}>
                Prices unavailable. Close and reopen to retry.
              </Text>
            ) : (
              !info.rows.length && (
                <Text style={muted}>
                  No recent in-stock prices. Open the product to check sellers.
                </Text>
              )
            )}
            {info.rows.map((row) => (
              <View
                key={row.url}
                style={{
                  borderTopWidth: 1,
                  borderColor: c.border,
                  paddingBottom: 10,
                  gap: 3,
                }}
              >
                <Action label={row.title} url={row.url} />
                <Text style={{ color: c.foreground }}>{row.detail}</Text>
                <Text style={muted}>{row.extra}</Text>
              </View>
            ))}
          </>
        )}
        {open &&
          info.kind === "parts" &&
          info.rows.map(({ item, price, detail }) => (
            <View
              key={item.itemId}
              style={{ borderTopWidth: 1, borderColor: c.border }}
            >
              <Action label={item.title} url={item.url} />
              <Text style={{ color: c.foreground }}>{price}</Text>
              <Text style={muted}>{detail}</Text>
              <Text style={muted}>
                Shipping, forwarding and import charges (EUR)
              </Text>
              <TextInput
                accessibilityLabel={`Delivery charges for ${item.title}`}
                value={
                  s.costs[rrrCostKey(item.itemId, s.home.shipToCountry)] ?? ""
                }
                onChangeText={(v) => s.quote(item.itemId, v)}
                keyboardType="decimal-pad"
                style={{
                  color: c.foreground,
                  borderWidth: 1,
                  borderColor: c.border,
                  minHeight: 44,
                  padding: 8,
                  borderRadius: 8,
                }}
              />
              <Action
                label={`Track RRR listing ${item.title}`}
                text="Track manually"
                onPress={() => trackRrr({ ...item, partSearch: s.terms })}
              />
            </View>
          ))}
      </View>
    </View>
  );
}
