import { Animated, Pressable, Text, View } from "react-native";
import { StockBadge } from "@/components/stock-badge";
import { getDistributorById } from "@shared/distributors";
import { useColors } from "@/hooks/use-colors";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { IconButton } from "@/components/ui/icon-button";
import type { Product, StockStatus } from "@/lib/types";
import type { BestDeal } from "@/lib/best-deal";

export function DetailHeader({
  product,
  bestDeal,
  scrollY,
  watchingAny,
  onToggleWatch,
  acquired,
  onToggleAcquired,
  isTracked = true,
  addingToWatchlist = false,
  findingPrices = false,
  onAddToWatchlist,
  onBack,
  stockStatus = "unknown",
}: {
  product: Product;
  bestDeal: BestDeal | null;
  scrollY?: Animated.Value;
  watchingAny: boolean;
  onToggleWatch: () => void;
  acquired: boolean;
  onToggleAcquired: () => void;
  isTracked?: boolean;
  addingToWatchlist?: boolean;
  findingPrices?: boolean;
  onAddToWatchlist?: () => void;
  onBack: () => void;
  stockStatus?: StockStatus;
}) {
  const colors = useColors();
  const region = bestDeal
    ? getDistributorById(bestDeal.distributorId)?.region
    : product.listings?.[0]
      ? getDistributorById(product.listings[0].distributorId)?.region
      : undefined;
  const parallaxStyle = scrollY
    ? {
        opacity: scrollY.interpolate({ inputRange: [-40, 0, 120], outputRange: [1, 1, 0.55], extrapolate: "clamp" }) as unknown as number,
        transform: [
          {
            translateY: scrollY.interpolate({ inputRange: [-80, 0, 160], outputRange: [-16, 0, 22], extrapolate: "clamp" }) as unknown as never,
          },
          {
            scale: scrollY.interpolate({ inputRange: [-80, 0, 160], outputRange: [1.04, 1, 0.98], extrapolate: "clamp" }) as unknown as never,
          },
        ],
      }
    : undefined;
  const content = (
    <View style={{ padding: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 4 }}>
        <IconButton
          icon="chevron.left"
          label="Back"
          onPress={onBack}
          size={44}
          iconSize={22}
          color={colors.primaryText}
          style={{ marginLeft: -8 }}
        />
        <Text style={{ color: colors.foreground, fontSize: 20, fontWeight: "700", flex: 1 }}>{product.name}</Text>
      </View>
      <Text style={{ color: colors.muted, fontSize: 13, marginTop: 4 }}>{product.brand} · {product.category} · {product.id.startsWith("retail-") ? product.retailVariant ? `Exact variant · ${product.retailVariant.title}` : "Starting price across variants" : product.modelNumber}</Text>
      {region ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{region}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 10 }}>
      {!isTracked ? (
        <Pressable
          onPress={onAddToWatchlist}
          disabled={addingToWatchlist || findingPrices}
          accessibilityRole="button"
          accessibilityLabel="Add to watchlist"
          accessibilityState={{ disabled: addingToWatchlist || findingPrices }}
          style={{
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 44,
            gap: 6,
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: 16,
            backgroundColor: colors.primary,
            opacity: addingToWatchlist || findingPrices ? 0.6 : 1,
          }}
        >
          <IconSymbol name="plus" size={14} color="#fff" />
          <Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>
            {addingToWatchlist ? "Adding…" : "Add to Watchlist"}
          </Text>
        </Pressable>
      ) : (
        <>
      {!product.marketplace && (watchingAny || stockStatus !== "in_stock") && <Pressable
        onPress={onToggleWatch}
        accessibilityRole="button"
        accessibilityLabel={watchingAny ? "Stop watching all distributors" : "Watch for restock across all distributors"}
        style={{
          alignSelf: "flex-start",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          minHeight: 44,
          gap: 6,
          paddingHorizontal: 12,
          paddingVertical: 7,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: watchingAny ? colors.successText : colors.primaryText,
        }}
      >
        <IconSymbol name={watchingAny ? "bell.fill" : "bell"} size={14} color={watchingAny ? colors.successText : colors.primaryText} />
        <Text style={{ color: watchingAny ? colors.successText : colors.primaryText, fontWeight: "600", fontSize: 13 }}>
          {watchingAny ? "Watching — tap to stop" : "Watch for restock"}
        </Text>
      </Pressable>}
      <Pressable
        onPress={onToggleAcquired}
        accessibilityRole="button"
        accessibilityLabel={acquired ? "Acquired — tap to undo" : "Mark as acquired"}
        accessibilityState={{ selected: acquired }}
        style={{
          alignSelf: "flex-start",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          minHeight: 44,
          gap: 6,
          paddingHorizontal: 12,
          paddingVertical: 7,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: acquired ? colors.successText : colors.primaryText,
        }}
      >
        <IconSymbol name="checkmark.circle.fill" size={14} color={acquired ? colors.successText : colors.primaryText} />
        <Text style={{ color: acquired ? colors.successText : colors.primaryText, fontWeight: "600", fontSize: 13 }}>
          {acquired ? "Acquired — tap to undo" : "Mark as acquired"}
        </Text>
      </Pressable>
        </>
      )}
      </View>
      <View style={{ marginTop: 8 }}><StockBadge status={stockStatus} /></View>
    </View>
  );
  if (!scrollY) return content;
  return <Animated.View style={parallaxStyle}>{content}</Animated.View>;
}
