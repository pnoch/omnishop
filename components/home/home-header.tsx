import {
  Platform,
  Pressable,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/use-colors";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { ConnectionBadge } from "@/components/connection-badge";
import { Heading } from "@/components/ui/heading";
import type { ConnectionStatus } from "@/lib/live-prices";

type Monitoring = { status: string };

export function ActivityHeader({
  greeting,
  connectionStatus,
  onOpenSettings,
  onOpenProfile,
}: {
  greeting: string;
  connectionStatus: ConnectionStatus;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
}) {
  const colors = useColors();
  return (
    <View style={{ paddingHorizontal: 16, gap: 8, marginVertical: 12 }}>
      <Heading
        style={{ fontSize: 20, fontWeight: "700", color: colors.foreground }}
      >
        {greeting}
      </Heading>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <Text style={{ color: colors.muted, flex: 1 }}>
          Here&apos;s what needs your attention.
        </Text>
        <ConnectionBadge
          status={connectionStatus}
          onPress={
            connectionStatus === "signed-out" || connectionStatus === "local"
              ? onOpenSettings
              : undefined
          }
        />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Open profile and settings"
          onPress={onOpenProfile}
          style={{ padding: 10 }}
        >
          <IconSymbol
            name="person.crop.circle.fill"
            size={24}
            color={colors.foreground}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function HomeHeader({
  onOpenSettings,
  onOpenAlerts,
  onAddProduct,
  monitoring,
  monitoringDismissed,
  onDismissMonitoring,
}: {
  onOpenSettings: () => void;
  onOpenAlerts: () => void;
  onAddProduct: () => void;
  monitoring: Monitoring;
  monitoringDismissed: boolean;
  onDismissMonitoring: () => void;
}) {
  const colors = useColors();
  return (
    <>
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 10,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View
            style={{
              backgroundColor: colors.primary,
              borderRadius: 10,
              padding: 5,
            }}
          >
            <IconSymbol name="cart.fill" size={21} color="#fff" />
          </View>
          <Heading
            level={1}
            style={{
              color: colors.foreground,
              fontWeight: "800",
              fontSize: 23,
              letterSpacing: -1,
              flex: 1,
            }}
          >
            OmniShop
          </Heading>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onOpenSettings}
            accessibilityLabel="Open settings"
            accessibilityRole="button"
            style={{ padding: 10 }}
          >
            <IconSymbol
              name="gearshape.fill"
              size={24}
              color={colors.foreground}
            />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open alerts and notifications"
            onPress={onOpenAlerts}
            style={{
              backgroundColor: colors.foreground + "0B",
              padding: 11,
              borderRadius: 24,
            }}
          >
            <IconSymbol name="bell" size={22} color={colors.foreground} />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          activeOpacity={0.85}
          accessibilityLabel="Add product"
          accessibilityRole="button"
          style={{
            backgroundColor: colors.foreground + "0B",
            borderRadius: 26,
            minHeight: 48,
            paddingHorizontal: 14,
            paddingVertical: 8,
            flexDirection: "row",
            gap: 10,
            alignItems: "center",
          }}
          onPress={() => {
            if (Platform.OS !== "web")
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onAddProduct();
          }}
        >
          <IconSymbol
            name="magnifyingglass"
            size={22}
            color={colors.foreground}
          />
          <Text style={{ color: colors.foreground, flex: 1, fontSize: 14 }}>
            Search products or model numbers
          </Text>
        </TouchableOpacity>
      </View>

      {!monitoringDismissed &&
        (monitoring.status === "stopped" || monitoring.status === "stale") && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              marginHorizontal: 16,
              marginBottom: 4,
              paddingVertical: 12,
              paddingHorizontal: 16,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: colors.warning + "55",
              backgroundColor: colors.warning + "1A",
            }}
          >
            <Pressable
              onPress={onOpenSettings}
              accessibilityRole="button"
              accessibilityLabel="Background monitoring may have stopped. Tap to fix."
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                flex: 1,
              }}
            >
              <IconSymbol
                name="exclamationmark.triangle.fill"
                size={18}
                color={colors.warningText}
              />
              <Text style={{ flex: 1, color: colors.foreground, fontSize: 13 }}>
                Background monitoring may have stopped — tap to fix.
              </Text>
            </Pressable>
            <Pressable
              onPress={onDismissMonitoring}
              accessibilityRole="button"
              accessibilityLabel="Dismiss monitoring warning"
              hitSlop={8}
            >
              <IconSymbol name="xmark" size={16} color={colors.muted} />
            </Pressable>
          </View>
        )}
    </>
  );
}
