import { Text, TouchableOpacity, View } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { Heading } from "@/components/ui/heading";

export function AlertsHeader({
  onRestockWatches,
}: {
  onRestockWatches: () => void;
}) {
  const colors = useColors();
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Heading
          level={1}
          numberOfLines={1}
          style={{
            color: colors.foreground,
            fontSize: 23,
            fontWeight: "700",
            flexShrink: 1,
            marginRight: 8,
          }}
        >
          Alerts
        </Heading>
        <TouchableOpacity
          activeOpacity={0.85}
          accessibilityLabel="Restock Watches"
          accessibilityRole="button"
          onPress={onRestockWatches}
          hitSlop={8}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 6,
            minHeight: 44,
            justifyContent: "center",
            borderRadius: 16,
            backgroundColor: colors.primary,
            flexShrink: 0,
          }}
        >
          <Text style={{ color: "#fff", fontSize: 13, fontWeight: "600" }}>
            Restock watches
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
