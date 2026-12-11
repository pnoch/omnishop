import {
  Platform,
  Text,
  View,
  TouchableOpacity,
  useWindowDimensions,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/use-colors";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { formatPrice } from "@shared/currency";
import type { WatchlistSummary } from "@/lib/watchlist-summary";
import type { StatusFilter } from "@/lib/watchlist-org";

export function SummaryCard({
  summary,
  displayCurrency,
  statusFilter,
  onStatusToggle,
  onViewStats,
}: {
  summary: WatchlistSummary;
  displayCurrency: string;
  statusFilter: StatusFilter;
  onStatusToggle: (status: StatusFilter) => void;
  onViewStats: () => void;
}) {
  const colors = useColors();
  const { width } = useWindowDimensions();
  // Four stat columns squeeze the labels below ~360px ("Back Order" wrapped
  // mid-word at 320px). Drop to a 2x2 grid instead of truncating.
  const stacked = width < 400;
  // Between 400 and 419px four columns fit if the longest label is shortened.
  const shortLabels = !stacked && width < 420;

  return (
    <View
      style={{
        marginHorizontal: 16,
        marginBottom: 12,
        padding: 16,
        borderRadius: 16,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <Text style={{ color: colors.muted, fontSize: 12 }}>
          Basket value
        </Text>
        <Text
          style={{
            color: colors.foreground,
            fontSize: 22,
            fontWeight: "700",
          }}
        >
          {summary.basketCount > 0
            ? formatPrice(summary.basketValue, displayCurrency)
            : "—"}
        </Text>
      </View>
      <Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>
        Best price per product · {summary.listingCount} offer
        {summary.listingCount === 1 ? "" : "s"} total{" "}
        {formatPrice(summary.totalValue, displayCurrency)}
        {summary.basketExcluded > 0
          ? ` · ${summary.basketExcluded} without a price`
          : ""}
      </Text>
      <View
        style={{
          flexDirection: "row",
          flexWrap: stacked ? "wrap" : "nowrap",
          rowGap: stacked ? 10 : 0,
          marginTop: 12,
          gap: 4,
        }}
      >
        {(
          [
            {
              key: "in_stock",
              label: "In Stock",
              value: summary.inStock,
              color: colors.successText,
            },
            {
              key: "back_order",
              label: "Back Order",
              value: summary.backOrder,
              color: colors.warningText,
            },
            {
              key: "out_of_stock",
              label: "Out of Stock",
              value: summary.outOfStock,
              color: colors.errorText,
            },
          ] as const
        ).map((col) => (
          <TouchableOpacity activeOpacity={0.7}
            key={col.key}
            onPress={() => {
              if (Platform.OS !== "web")
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onStatusToggle(statusFilter === col.key ? "all" : col.key);
            }}
            style={{
              flexGrow: 1,
              flexBasis: stacked ? "46%" : 0,
              flexShrink: 1,
              borderRadius: 10,
              paddingVertical: 4,
              paddingHorizontal: stacked ? 6 : 3,
              backgroundColor:
                statusFilter === col.key
                  ? col.color + "22"
                  : "transparent",
            }}
            accessibilityLabel={`Filter by ${col.label}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: statusFilter === col.key }}
          >
            <Text
              style={{ color: col.color, fontSize: 16, fontWeight: "600" }}
            >
              {col.value}
            </Text>
            <Text
              style={{ color: colors.muted, fontSize: 12 }}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {shortLabels && col.key === "out_of_stock" ? "Out" : col.label}
            </Text>
          </TouchableOpacity>
        ))}
        <View
          style={{
            flexGrow: 1,
            flexBasis: stacked ? "46%" : 0,
            flexShrink: 1,
            paddingHorizontal: stacked ? 6 : 0,
          }}
        >
          <Text
            style={{
              color: colors.foreground,
              fontSize: 16,
              fontWeight: "600",
            }}
          >
            {summary.listingCount}
          </Text>
          <Text
            style={{ color: colors.muted, fontSize: 12 }}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            Listings
          </Text>
        </View>
      </View>
      <TouchableOpacity activeOpacity={0.7}
        onPress={() => {
          if (Platform.OS !== "web")
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          onViewStats();
        }}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          marginTop: 12,
          paddingTop: 12,
          minHeight: 44,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}
        accessibilityLabel="View statistics"
        accessibilityRole="button"
      >
        <Text
          style={{ color: colors.primaryText, fontSize: 13, fontWeight: "600" }}
        >
          View statistics
        </Text>
        <IconSymbol name="chevron.right" size={12} color={colors.primaryText} />
      </TouchableOpacity>
    </View>
  );
}
