import { useEffect, useState } from "react";
import {
  alternatePartsQueries,
  orderEbayOffers,
  regionalSearchLinks,
  usedPartsUrl,
  usedOffers,
} from "@/shared/ebay-search";
import {
  ActivityIndicator,
  Image,
  Linking,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useColors } from "@/hooks/use-colors";
import { fetchEbaySearch } from "@/lib/server-marketplace";
import { convertPrice } from "@/lib/currency";
import { getSettings } from "@/lib/storage";
import { ebayOfferSummary } from "@/lib/group-summary";
import { formatPrice } from "@shared/currency";
import {
  EBAY_SEARCH_QUERY_MAX,
  type EbaySearchListing,
  type EbaySearchResult,
  type PartMode,
} from "@/shared/ebay-search";
import { matchesPartCode } from "@/shared/search-match";
import { ProductImageFallback } from "@/components/ui/product-image-fallback";

function ListingThumbnail({
  url,
  title,
}: {
  url?: string | null;
  title: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return <ProductImageFallback size={56} marginRight={0} />;
  }
  return (
    <Image
      source={{ uri: url }}
      onError={() => setFailed(true)}
      style={{ width: 56, height: 56, borderRadius: 8 }}
      accessibilityLabel={title}
    />
  );
}

export function EbayResultsSection({
  query,
  onTrack,
  usedParts = false,
  partMode,
}: {
  query: string;
  onTrack: (listing: EbaySearchListing) => void;
  usedParts?: boolean;
  partMode?: PartMode;
}) {
  const colors = useColors();
  const [result, setResult] = useState<EbaySearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [displayCurrency, setDisplayCurrency] = useState("USD");
  const [shipToCountry, setShipToCountry] = useState<string | undefined>();
  useEffect(() => {
    let active = true;
    void getSettings()
      .then((settings) => {
        if (!active) return;
        setDisplayCurrency(settings?.displayCurrency ?? "USD");
        setShipToCountry(settings?.shipToCountry);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [lowest, setLowest] = useState(false);
  const [refinement, setRefinement] = useState("");
  const alternatives = usedParts ? alternatePartsQueries(query) : [];
  const trimmed = alternatives.includes(refinement) ? refinement : query.trim();
  const eligible =
    trimmed.length >= 2 &&
    trimmed.length <= EBAY_SEARCH_QUERY_MAX &&
    !/^https?:\/\//i.test(trimmed);
  useEffect(() => {
    if (!eligible) return;
    let active = true;
    // Defer the reset so the effect does not synchronously cascade state updates.
    queueMicrotask(() => {
      if (!active) return;
      setResult(null);
      setLoading(true);
    });
    const timer = setTimeout(() => {
      const options = {
        ...(usedParts ? { usedParts: true } : {}),
        ...(shipToCountry ? { shipToCountry } : {}),
        ...(retry > 0 ? { force: true } : {}),
      };
      const request =
        usedParts || shipToCountry || retry > 0
          ? fetchEbaySearch(trimmed, options)
          : fetchEbaySearch(trimmed);
      void request
        .then((value) => {
          if (!active) return;
          setResult(usedParts ? usedOffers(value) : value);
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          setResult({ kind: "unavailable", reason: "network" });
          setLoading(false);
        });
    }, 700);
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [trimmed, eligible, retry, usedParts, shipToCountry]);
  if (!eligible) return null;
  return (
    <View
      style={{
        marginHorizontal: 16,
        marginBottom: 16,
        padding: 14,
        borderRadius: 16,
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
      }}
    >
      <Text
        style={{ color: colors.foreground, fontSize: 17, fontWeight: "700" }}
      >
        eBay listings
      </Text>
      {alternatives.length > 0 && (
        <View>
          <Text style={{ color: colors.muted }}>
            Try another description. Check the component with the seller.
          </Text>
          {[query, ...alternatives].map((term) => (
            <TouchableOpacity
              key={term}
              accessibilityRole="button"
              accessibilityState={{ selected: term === trimmed }}
              accessibilityLabel={`Search for ${term}`}
              onPress={() => {
                setRefinement(term);
                setRetry(0);
              }}
              style={{ minHeight: 48, justifyContent: "center" }}
            >
              <Text
                style={{
                  color:
                    term === trimmed ? colors.foreground : colors.primaryText,
                  fontWeight: term === trimmed ? "700" : "500",
                }}
              >
                {term === trimmed ? "✓ " : ""}
                {term}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {loading && (
        <View style={{ flexDirection: "row", gap: 8, paddingVertical: 12 }}>
          <ActivityIndicator color={colors.primaryText} />
          <Text style={{ color: colors.muted }}>Searching eBay…</Text>
        </View>
      )}
      {result?.kind === "empty" && (
        <Text style={{ color: colors.muted, paddingTop: 8 }}>
          No eBay matches for this search.
        </Text>
      )}
      {result?.kind === "unavailable" && (
        <View style={{ paddingTop: 8 }}>
          <Text style={{ color: colors.muted }}>
            {result.reason === "not_configured"
              ? "Online marketplace search is unavailable in this build because no reachable API server was configured."
              : result.reason === "blocked"
                ? "eBay is blocking automated searches right now. Open a regional search below."
                : result.reason === "busy"
                  ? "The search service is busy. Try again in a moment."
                  : result.reason === "unreadable"
                    ? "eBay returned a page the app could not read. Try again later."
                    : result.reason === "credentials"
                      ? "eBay search is temporarily unavailable. Try again later."
                      : "Could not reach the search service. Check your connection and try again."}
          </Text>
          {result.reason !== "not_configured" && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Retry eBay search"
              onPress={() => setRetry((value) => value + 1)}
              style={{ paddingVertical: 12 }}
            >
              <Text style={{ color: colors.primaryText }}>Retry</Text>
            </TouchableOpacity>
          )}
          {!usedParts && result.reason === "blocked" && (
            <TouchableOpacity
              accessibilityRole="link"
              accessibilityLabel="Open this search on eBay"
              onPress={() => {
                const url = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(trimmed)}`;
                void Linking.openURL(url).catch(() => {});
              }}
              style={{ paddingVertical: 12 }}
            >
              <Text style={{ color: colors.primaryText }}>Open on eBay</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {usedParts && (
        <TouchableOpacity
          accessibilityRole="link"
          accessibilityLabel="Open used parts on eBay"
          onPress={() => void Linking.openURL(usedPartsUrl(trimmed)).catch(() => {})}
          style={{ minHeight: 48, justifyContent: "center" }}
        >
          <Text style={{ color: colors.primaryText }}>Search eBay US ↗</Text>
        </TouchableOpacity>
      )}
      {result && result.kind !== "results" && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16 }}>
          {regionalSearchLinks(trimmed, usedParts).map((link) => (
            <TouchableOpacity
              key={link.url}
              accessibilityRole="link"
              accessibilityLabel={link.label}
              onPress={() => void Linking.openURL(link.url).catch(() => {})}
              style={{ minHeight: 48, justifyContent: "center" }}
            >
              <Text style={{ color: colors.primaryText }}>{link.label} ↗</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {result?.kind === "results" && (
        <>
          {!!result.unavailableMarkets?.length && (
            <Text style={{ color: colors.muted }}>
              Unavailable: {result.unavailableMarkets.join(", ")}
            </Text>
          )}
          {result.listings.length > 1 && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={
                lowest
                  ? "Restore relevance"
                  : shipToCountry
                    ? "Sort by delivered total"
                    : "Lowest item price"
              }
              onPress={() => setLowest(!lowest)}
              style={{ minHeight: 48, justifyContent: "center" }}
            >
              <Text style={{ color: colors.primaryText }}>
                {lowest
                  ? "Restore relevance"
                  : shipToCountry
                    ? "Sort by delivered total"
                    : "Lowest item price"}
              </Text>
            </TouchableOpacity>
          )}
          {lowest && (
            <Text style={{ color: colors.muted }}>
              {shipToCountry
                ? `Loaded offers only · Item + seller shipping to ${shipToCountry} before import charges. Unknown shipping last.`
                : `Loaded offers only · Approximate ${displayCurrency} order of item prices before shipping and tax. Unknown prices last.`}
            </Text>
          )}
          <Text style={{ color: colors.muted, fontSize: 12, paddingTop: 4 }}>
            Observed offers for your query. Confirm model, condition, and
            shipping before tracking.
          </Text>
          {(lowest
            ? orderEbayOffers(result.listings, displayCurrency, convertPrice, {
                destination: shipToCountry,
              })
            : result.listings
          ).map((item) => {
            // eBay returns the seller's native currency; show the converted amount
            // too so offers are comparable with the rest of the app.
            const converted =
              item.price !== null &&
              item.currency &&
              item.currency !== displayCurrency
                ? convertPrice(item.price, item.currency, displayCurrency)
                : null;
            const offer = ebayOfferSummary(item, {
              displayCurrency,
              shipToCountry,
            });
            return (
              <View
                key={item.itemId}
                style={{
                  flexDirection: "row",
                  gap: 10,
                  borderBottomWidth: 0.5,
                  borderBottomColor: colors.border,
                  paddingVertical: 12,
                }}
              >
                <ListingThumbnail url={item.imageUrl} title={item.title} />
                <View style={{ flex: 1 }}>
                  <TouchableOpacity
                    accessibilityRole="link"
                    accessibilityLabel={`Open listing ${item.title}`}
                    onPress={() =>
                      void Linking.openURL(item.regionalUrl ?? item.url).catch(
                        () => {},
                      )
                    }
                    style={{ minHeight: 48, justifyContent: "center" }}
                  >
                    <Text
                      style={{ color: colors.foreground, fontWeight: "600" }}
                      numberOfLines={3}
                    >
                      {item.title}
                    </Text>
                    <Text style={{ color: colors.primaryText }}>
                      eBay {item.market} ↗
                      {item.country ? ` · Item in ${item.country}` : ""}
                    </Text>
                  </TouchableOpacity>
                  {usedParts && partMode === "oem" && (
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      {matchesPartCode(trimmed, item.title)
                        ? "OEM code in title · Fitment unverified"
                        : "Possible match · Check OEM code"}
                    </Text>
                  )}
                  <Text style={{ color: colors.primaryText, paddingTop: 4 }}>
                    {item.price !== null && item.currency
                      ? formatPrice(item.price, item.currency)
                      : "Price not available"}
                  </Text>
                  {converted !== null && (
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      ≈ {formatPrice(converted, displayCurrency)}
                    </Text>
                  )}
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    {offer.shipping}
                  </Text>
                  {offer.delivered !== "" && (
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      {offer.delivered}
                    </Text>
                  )}
                  {item.condition && (
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      {item.condition}
                    </Text>
                  )}
                  {item.seller && (
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      Seller: {item.seller}
                    </Text>
                  )}
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Track eBay listing ${item.title}`}
                  onPress={() =>
                    onTrack(usedParts ? { ...item, partSearch: trimmed } : item)
                  }
                  style={{ alignSelf: "center", padding: 10 }}
                >
                  <Text
                    style={{ color: colors.primaryText, fontWeight: "700" }}
                  >
                    Track
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}
