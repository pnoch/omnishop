import { Text, TouchableOpacity, View } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { Heading } from "@/components/ui/heading";
import { AlertsFab } from "./alerts-fab";

export function AlertsHeader({
  onRestockWatches,
  onAdd,
}: {
  onAdd?: () => void;
  onRestockWatches: () => void;
}) {
  const colors = useColors();
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <Heading
          level={1}
          numberOfLines={1}
          style={{
            color: colors.foreground,
            fontSize: 28,
            fontWeight: "800",
            marginRight: "auto",
          }}
        >
          Alerts
        </Heading>
        <TouchableOpacity
          activeOpacity={0.85}
          accessibilityLabel="Restock Watches"
          accessibilityRole="button"
          onPress={onRestockWatches}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 6,
            minHeight: 44,
            justifyContent: "center",
            borderRadius: 22,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            flexShrink: 0,
          }}
        >
          <Text style={{ color: colors.primaryText, fontSize: 13, fontWeight: "600" }}>
            Restock watches
          </Text>
        </TouchableOpacity>
        {onAdd && <AlertsFab onPress={onAdd} />}
      </View>
    </View>
  );
}
