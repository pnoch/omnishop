import {
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { formatPrice } from "@shared/currency";
import { useColors } from "@/hooks/use-colors";
import { openListingUrl } from "@/lib/listing-utils";
import type { ComparisonItem } from "@/lib/product-comparison";

function ComparisonColumn({
  item,
  lowest,
  onRemove,
}: {
  item: ComparisonItem;
  lowest: boolean;
  onRemove: (id: string) => void;
}) {
  const c = useColors();
  const muted = { color: c.muted, fontSize: 12 };
  const row = (label: string, value: string) => (
    <View style={{ gap: 2 }}>
      <Text style={{ color: c.muted, fontSize: 11, fontWeight: "700" }}>
        {label.toUpperCase()}
      </Text>
      <Text style={{ color: c.foreground, fontSize: 13 }}>{value}</Text>
    </View>
  );
  return (
    <View
      style={{
        width: 220,
        minWidth: 0,
        borderWidth: lowest ? 2 : 1,
        borderColor: lowest ? c.primary : c.border,
        borderRadius: 14,
        backgroundColor: c.surface,
        padding: 12,
        gap: 8,
      }}
    >
      {lowest && (
        <Text style={{ color: c.primaryText, fontSize: 12, fontWeight: "700" }}>
          Lowest delivered estimate
        </Text>
      )}
      <Pressable
        accessibilityRole={item.url ? "link" : "button"}
        accessibilityLabel={`Open compared product ${item.title}`}
        onPress={() => {
          if (item.url) void openListingUrl(item.url);
        }}
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <Text style={{ color: c.primaryText, fontWeight: "700", fontSize: 15 }}>
          {item.title}
        </Text>
      </Pressable>
      <Text style={muted}>{item.subtitle}</Text>
      {row("Price", item.priceLabel)}
      {row("Delivered", item.deliveredLabel)}
      {row("Shipping", item.shippingLabel)}
      {row("Availability", item.availabilityLabel)}
      {row("Source", item.source)}
      {row("Condition", item.condition ?? "Not reported")}
      {row("Seller country", item.country ?? "Unknown")}
      {row(
        "Estimate context",
        `${item.displayCurrency}${item.destination ? ` to ${item.destination}` : " · destination not set"}`,
      )}
      {item.evidence && row("Evidence", item.evidence)}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${item.title} from comparison`}
        onPress={() => onRemove(item.id)}
        style={{
          minHeight: 44,
          justifyContent: "center",
          alignItems: "center",
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 10,
        }}
      >
        <Text style={{ color: c.primaryText, fontWeight: "600" }}>Remove</Text>
      </Pressable>
    </View>
  );
}

export function ComparisonItemsView({
  items,
  message,
  onRemove,
  onClear,
  onBack,
}: {
  items: ComparisonItem[];
  message?: string;
  onRemove: (id: string) => void;
  onClear: () => void;
  onBack: () => void;
}) {
  const c = useColors();
  const delivered = items
    .map((item) => ({
      item,
      total: item.deliveredTotal,
      currency: item.displayCurrency,
    }))
    .filter(
      (
        row,
      ): row is {
        item: ComparisonItem;
        total: number;
        currency: string;
      } =>
        row.total !== null &&
        Number.isFinite(row.total) &&
        row.item.deliveredLabel.includes(row.item.displayCurrency),
    )
    .sort((a, b) => a.total - b.total);
  const lowest = delivered[0];
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back from comparison"
          onPress={onBack}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={{ color: c.primaryText, fontWeight: "600" }}>
            ‹ Back
          </Text>
        </Pressable>
        <Text style={{ color: c.foreground, fontWeight: "800", fontSize: 20 }}>
          Compare products
        </Text>
        {items.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear comparison"
            onPress={onClear}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ color: c.muted, fontWeight: "600" }}>Clear</Text>
          </Pressable>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        {message ? (
          <Text
            accessibilityLiveRegion="polite"
            style={{ marginHorizontal: 16, color: c.muted, marginBottom: 8 }}
          >
            {message}
          </Text>
        ) : null}
        {items.length === 0 ? (
          <View style={{ padding: 24, gap: 8 }}>
            <Text style={{ color: c.foreground, fontWeight: "700", fontSize: 17 }}>
              No products to compare yet
            </Text>
            <Text style={{ color: c.muted }}>
              Add products with the Compare button in search results or your
              saved watchlist.
            </Text>
          </View>
        ) : (
          <>
            {lowest && (
              <Text
                style={{
                  marginHorizontal: 16,
                  marginBottom: 10,
                  color: c.foreground,
                  fontWeight: "600",
                }}
              >
                Lowest delivered estimate:{" "}
                {formatPrice(lowest.total, lowest.currency)}{" "}
                {lowest.currency} · {lowest.item.title}
              </Text>
            )}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={true}
              contentContainerStyle={{
                paddingHorizontal: 16,
                gap: 12,
                paddingBottom: 8,
              }}
            >
              {items.map((item) => (
                <ComparisonColumn
                  key={item.id}
                  item={item}
                  lowest={lowest?.item.id === item.id}
                  onRemove={onRemove}
                />
              ))}
            </ScrollView>
          </>
        )}
      </ScrollView>
    </View>
  );
}
