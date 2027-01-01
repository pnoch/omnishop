import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { formatPrice } from "@shared/currency";
import {
  rrrSearchUrl,
  compareRrrOffers,
  rrrCodeMatches,
  rrrCodes,
  type RrrSearchListing,
  type RrrSearchResult,
} from "@/shared/rrr-search";
import { useColors } from "@/hooks/use-colors";
import { convertPrice } from "@/lib/currency";
import { fetchRrrSearch } from "@/lib/server-marketplace";
import { getSettings } from "@/lib/storage";
import { ProductImageFallback } from "@/components/ui/product-image-fallback";

function RrrThumbnail({ url, title }: { url: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <ProductImageFallback size={56} marginRight={0} />;
  return (
    <Image
      source={{ uri: url }}
      onError={() => setFailed(true)}
      style={{ width: 56, height: 56, borderRadius: 8 }}
      accessibilityLabel={title}
    />
  );
}

export function RrrResultsSection({
  partNumber,
  onTrack,
}: {
  partNumber: string;
  onTrack: (listing: RrrSearchListing) => void;
}) {
  const colors = useColors();
  const [result, setResult] = useState<RrrSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [costs, setCosts] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(false);
  const [displayCurrency, setDisplayCurrency] = useState("USD");
  const trimmed = partNumber.trim();
  const eligible = trimmed.length >= 2 && trimmed.length <= 60;

  useEffect(() => {
    let active = true;
    void getSettings()
      .then((settings) => {
        if (active) setDisplayCurrency(settings?.displayCurrency ?? "USD");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!eligible) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setResult(null);
      setCosts({});
      setSort(false);
      setLoading(true);
    });
    void fetchRrrSearch(trimmed, retry > 0 ? { force: true } : undefined)
      .then((value) => {
        if (!active) return;
        setResult(value);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setResult({ kind: "unavailable", reason: "network" });
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [trimmed, eligible, retry]);

  if (!eligible) return null;
  const searchLink = rrrSearchUrl(trimmed);
  const unavailableText =
    result?.kind === "unavailable"
      ? result.reason === "not_configured"
        ? "RRR live search is unavailable in this build because no reachable API server was configured."
        : result.reason === "blocked"
          ? "RRR is blocking automated searches right now. Try again later, or open RRR directly."
          : result.reason === "busy"
            ? "The RRR search service is busy. Try again in a moment."
            : result.reason === "unreadable"
              ? "RRR returned a page OmniShop could not read. Open RRR directly to check this part."
              : "Could not reach the RRR search service. Check your connection and try again."
      : "";
  const openLink = () => {
    void Linking.openURL(searchLink).catch(() => {});
  };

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
        RRR used parts
      </Text>
      {loading && (
        <View style={{ flexDirection: "row", gap: 8, paddingVertical: 12 }}>
          <ActivityIndicator color={colors.primaryText} />
          <Text style={{ color: colors.muted }}>Searching RRR…</Text>
        </View>
      )}
      {!loading && result?.kind === "empty" && (
        <Text style={{ color: colors.muted, paddingTop: 8 }}>
          No used RRR listings matched this part number.
        </Text>
      )}
      {!loading && result?.kind === "unavailable" && (
        <View style={{ paddingTop: 8 }}>
          <Text style={{ color: colors.muted }}>{unavailableText}</Text>
          {result.reason !== "not_configured" && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Retry RRR search"
              onPress={() => setRetry((value) => value + 1)}
              style={{ paddingVertical: 12 }}
            >
              <Text style={{ color: colors.primaryText }}>Retry</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {result?.kind === "results" && (
        <>
          <Text style={{ color: colors.muted, fontSize: 12, paddingTop: 4 }}>
            European dismantlers. Listed prices may include VAT; confirm
            shipping, import charges and fitment before tracking.
            {result.totalCount > result.listings.length
              ? ` Showing ${result.listings.length} of ${result.totalCount} offers.`
              : ""}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12, paddingTop: 6 }}>
            Enter shipping, forwarding and import charges together in EUR. Use 0
            only if confirmed. Estimates apply to this search only.
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: "center" }}
            onPress={() => setSort(!sort)}
          >
            <Text style={{ color: colors.primaryText }}>
              {sort ? "Restore listing order" : "Sort by delivered estimate"}
            </Text>
          </TouchableOpacity>
          {compareRrrOffers(result.listings, costs, sort).map(
            ({ item, total }) => {
              const converted =
                item.currency !== displayCurrency
                  ? convertPrice(item.price, item.currency, displayCurrency)
                  : null;
              const sellerCountry =
                item.sellerCountryName ?? item.sellerCountry ?? "Europe";
              return (
                <View
                  key={item.itemId}
                  style={{
                    flexDirection: "row",
                    gap: 10,
                    paddingVertical: 10,
                    borderTopWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <RrrThumbnail url={item.imageUrl} title={item.title} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <TouchableOpacity
                      accessibilityRole="link"
                      accessibilityLabel={`Open RRR listing ${item.title}`}
                      onPress={() => {
                        void Linking.openURL(item.url).catch(() => {});
                      }}
                    >
                      <Text
                        style={{ color: colors.primaryText, fontWeight: "600" }}
                      >
                        {item.title}
                      </Text>
                    </TouchableOpacity>
                    {item.fitment && (
                      <Text style={{ color: colors.muted, fontSize: 12 }}>
                        Donor vehicle: {item.fitment}
                      </Text>
                    )}
                    <Text style={{ color: colors.foreground, fontSize: 12 }}>
                      {rrrCodes(item)}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      {rrrCodeMatches(item, trimmed)
                        ? "OEM code matches search · Fitment unverified"
                        : "Check OEM code against search · Fitment unverified"}
                    </Text>
                    <Text style={{ color: colors.foreground, fontSize: 13 }}>
                      {item.seller ?? "Check seller"} · {sellerCountry}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      {item.condition}
                      {item.warrantyDays
                        ? ` · ${item.warrantyDays}-day warranty`
                        : ""}
                      {` · ${item.availability === "instant" ? "Ready to ship" : "Check availability"}`}
                    </Text>
                    <Text
                      style={{ color: colors.foreground, fontWeight: "700" }}
                    >
                      {formatPrice(item.price, item.currency)}
                      {converted !== null
                        ? ` · ≈ ${formatPrice(converted, displayCurrency)}`
                        : ""}
                    </Text>
                    {item.currency === "EUR" && (
                      <>
                        <TextInput
                          accessibilityLabel={`Extra costs in EUR for ${item.title}, ${item.seller ?? item.itemId}`}
                          placeholder="Extra costs (EUR)"
                          placeholderTextColor={colors.muted}
                          keyboardType="decimal-pad"
                          style={{
                            minHeight: 44,
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderRadius: 8,
                            paddingHorizontal: 6,
                            color: colors.foreground,
                          }}
                          value={costs[item.itemId] ?? ""}
                          onChangeText={(value) =>
                            setCosts((prev) => ({
                              ...prev,
                              [item.itemId]: value,
                            }))
                          }
                        />
                        <Text
                          style={{ color: colors.foreground, fontSize: 13 }}
                        >
                          {total !== null
                            ? `Delivered estimate: ${formatPrice(total, "EUR")}`
                            : costs[item.itemId]
                              ? "Enter a valid amount with up to two decimals."
                              : "Delivery cost unknown"}
                        </Text>
                      </>
                    )}
                  </View>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`Track RRR listing ${item.title}`}
                    onPress={() => onTrack({ ...item, partSearch: trimmed })}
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
            },
          )}
        </>
      )}
      {!loading && result?.kind !== "results" && (
        <TouchableOpacity
          accessibilityRole="link"
          accessibilityLabel="Open RRR used-parts search"
          onPress={openLink}
          style={{ paddingVertical: 12 }}
        >
          <Text style={{ color: colors.primaryText }}>
            Open RRR used-parts search
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
