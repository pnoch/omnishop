import { Text, View, useWindowDimensions } from "react-native";
import { IconActionButton } from "@/components/ui/icon-action-button";
import { formatLastRefreshed } from "@/lib/last-refreshed";
import type { Product } from "@/lib/types";
import type { useColors } from "@/hooks/use-colors";
import type { GestureResponderEvent } from "react-native";

type Colors = ReturnType<typeof useColors>;

export function ProductCardFooter({
  colors,
  product,
  distributorCount,
  refreshColorKey,
  acquired,
  hasAlert = false,
  onToggleAlert,
  onToggleAcquired,
  onToggleAcquiredPress,
  onToggleCompare,
  compared = false,
  onTagPress,
  onDeletePress,
}: {
  colors: Colors;
  product: Product;
  distributorCount: number;
  refreshColorKey: "green" | "yellow" | "red" | "gray";
  acquired: boolean;
  hasAlert?: boolean;
  onToggleAlert?: (e?: GestureResponderEvent) => void;
  onToggleAcquired?: () => void;
  onToggleAcquiredPress: (e?: GestureResponderEvent) => void;
  onToggleCompare?: (e?: GestureResponderEvent) => void;
  compared?: boolean;
  onTagPress: (e?: GestureResponderEvent) => void;
  onDeletePress: (e?: GestureResponderEvent) => void;
}) {
  const { width } = useWindowDimensions();
  const compact = width < 500;
  const colorMap = {
    green: colors.successText,
    yellow: colors.warningText,
    red: colors.errorText,
    gray: colors.muted,
  };
  const summary = (
    <>
      <Text
        style={{ color: colors.muted, fontSize: 12 }}
        numberOfLines={1}
        ellipsizeMode="tail"
      >
        {distributorCount > 0
          ? `${distributorCount} distributor${distributorCount !== 1 ? "s" : ""} tracked`
          : "No distributor prices yet"}
      </Text>
      <Text
        style={{ color: colorMap[refreshColorKey], fontSize: 11 }}
        numberOfLines={1}
        ellipsizeMode="tail"
      >
        Updated {formatLastRefreshed(product.lastRefreshed)}
      </Text>
    </>
  );
  const actions = (
    <>
      {onToggleAlert && (
        <IconActionButton
          name={hasAlert ? "bell.fill" : "bell"}
          size={16}
          color={hasAlert ? colors.primary : colors.muted}
          onPress={onToggleAlert}
          accessibilityLabel={
            hasAlert ? "Manage price alert" : "Set price alert"
          }
          accessibilityHint="Opens this product to set a price alert"
          accessibilityState={{ selected: hasAlert }}
          style={{ marginRight: 4 }}
        />
      )}
      {onToggleAcquired && (
        <IconActionButton
          name="checkmark.circle.fill"
          size={16}
          color={acquired ? colors.success : colors.muted}
          onPress={onToggleAcquiredPress}
          accessibilityLabel={
            acquired ? "Mark as not acquired" : "Mark as acquired"
          }
          accessibilityState={{ selected: acquired }}
          style={{ marginRight: 4 }}
        />
      )}
      {onToggleCompare && (
        <IconActionButton
          name={compared ? "checkmark.circle.fill" : "plus.circle.fill"}
          size={16}
          color={compared ? colors.primary : colors.muted}
          onPress={onToggleCompare}
          accessibilityLabel={
            compared
              ? `Remove ${product.name} from comparison`
              : `Compare ${product.name}`
          }
          accessibilityState={{ selected: compared }}
          style={{ marginRight: 4 }}
        />
      )}
      <IconActionButton
        name="tag.fill"
        size={16}
        color={(product.tags?.length ?? 0) > 0 ? colors.primary : colors.muted}
        onPress={onTagPress}
        accessibilityLabel="Edit tags"
        style={{ marginRight: 4 }}
      />
      <IconActionButton
        name="trash.fill"
        size={16}
        color={colors.errorText}
        onPress={onDeletePress}
        accessibilityLabel="Delete product"
        accessibilityHint="Removes this product from your watchlist"
      />
    </>
  );

  if (compact) {
    return (
      <View
        style={{
          marginTop: 8,
          paddingTop: 8,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          gap: 2,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <Text
            style={{ color: colors.muted, fontSize: 12, flexShrink: 1 }}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {distributorCount > 0
              ? `${distributorCount} distributor${distributorCount !== 1 ? "s" : ""} tracked`
              : "No distributor prices yet"}
          </Text>
          <Text
            style={{
              color: colorMap[refreshColorKey],
              fontSize: 11,
              flexShrink: 0,
            }}
            numberOfLines={1}
          >
            Updated {formatLastRefreshed(product.lastRefreshed)}
          </Text>
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-end",
          }}
        >
          {actions}
        </View>
      </View>
    );
  }

  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginTop: 8,
        paddingTop: 4,
        borderTopWidth: 1,
        borderTopColor: colors.border,
      }}
    >
      <View style={{ flex: 1, marginRight: 6, minWidth: 0 }}>
        {summary}
      </View>
      {actions}
    </View>
  );
}
