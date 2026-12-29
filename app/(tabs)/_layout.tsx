import {
  BottomTabBar,
  Tabs,
  type BottomTabBarProps,
} from "expo-router/js-tabs";
import { useRouter } from "expo-router";

import { HapticTab } from "@/components/haptic-tab";
import { IconSymbol } from "@/components/ui/icon-symbol";
import {
  Image,
  Platform,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useColors } from "@/hooks/use-colors";
import { useAlertBadge } from "@/hooks/use-alert-badge";

function SidebarBrand({ colors }: { colors: ReturnType<typeof useColors> }) {
  return (
    <View style={{ flex: 1, paddingTop: 20, paddingHorizontal: 20 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Image
          source={require("../../assets/images/icon.png")}
          style={{ width: 36, height: 36, borderRadius: 10 }}
        />
        <View style={{ minWidth: 0 }}>
          <Text
            style={{
              color: colors.foreground,
              fontWeight: "700",
              fontSize: 16,
              letterSpacing: 0.2,
            }}
          >
            OmniShop
          </Text>
          <Text style={{ color: colors.muted, fontSize: 11 }}>
            Stock &amp; price radar
          </Text>
        </View>
      </View>
    </View>
  );
}

function ShoppingDock(props: BottomTabBarProps) {
  const router = useRouter();
  const colors = useColors();
  const { insets } = props;
  const shadow = { boxShadow: "0 3px 16px rgba(0,0,0,0.15)" };
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        paddingBottom: Math.max(insets.bottom, 12),
        paddingTop: 8,
        paddingHorizontal: Math.max(12, insets.left, insets.right),
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          width: "100%",
          maxWidth: 358,
          alignSelf: "center",
          gap: 10,
        }}
      >
        <View
          style={{
            flex: 1,
            borderRadius: 34,
            backgroundColor: colors.surface,
            ...shadow,
          }}
        >
          <BottomTabBar
            {...props}
            insets={{ left: 0, right: 0, top: 0, bottom: 0 }}
          />
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Search products"
          onPress={() =>
            router.push({ pathname: "/search", params: { focus: "1" } })
          }
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.primary,
            ...shadow,
          }}
        >
          <IconSymbol name="magnifyingglass" size={26} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function renderShoppingDock(props: BottomTabBarProps) {
  return <ShoppingDock {...props} />;
}

export default function TabLayout() {
  const colors = useColors();
  const alertBadgeCount = useAlertBadge();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === "web" && width >= 960;
  const sidebarBackground = () => <SidebarBrand colors={colors} />;

  const screenOptions = {
    tabBarActiveTintColor: isWide ? colors.primaryText : colors.foreground,
    tabBarActiveBackgroundColor: isWide ? undefined : colors.foreground + "0E",
    tabBarItemStyle: isWide
      ? undefined
      : { borderRadius: 28, overflow: "hidden" as const },
    tabBarInactiveTintColor: isWide ? colors.muted : colors.foreground,
    headerShown: false,
    tabBarButton: HapticTab,
    tabBarPosition: isWide ? "left" : "bottom",
    tabBarVariant: isWide ? "material" : "uikit",
    tabBarLabelPosition: isWide ? "beside-icon" : "below-icon",
    tabBarLabelStyle: isWide
      ? { fontSize: 14, fontWeight: "600" as const }
      : { fontSize: 11, lineHeight: 14 },
    tabBarBackground: isWide ? sidebarBackground : undefined,
    tabBarStyle: isWide
      ? {
          width: 248,
          backgroundColor: colors.surface,
          borderRightColor: colors.border,
          borderRightWidth: 1,
          paddingTop: 92,
          paddingHorizontal: 12,
        }
      : {
          paddingVertical: 5,
          paddingHorizontal: 5,
          height: 62,
          borderRadius: 34,
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderTopWidth: 1,
          elevation: 0,
        },
  } as const;

  const hiddenTabOptions = {
    tabBarButton: () => null,
    tabBarItemStyle: { display: "none" },
  } as const;

  return (
    <Tabs
      screenOptions={screenOptions}
      tabBar={isWide ? undefined : renderShoppingDock}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => (
            <IconSymbol size={23} name="house.fill" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: "Browse",
          tabBarIcon: ({ color }) => (
            <IconSymbol size={23} name="list.bullet" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="watchlist"
        options={{
          title: "Saved",
          tabBarIcon: ({ color }) => (
            <IconSymbol size={23} name="heart.fill" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="drops"
        options={
          isWide
            ? {
                title: "Drops",
                tabBarIcon: ({ color }) => (
                  <IconSymbol
                    size={28}
                    name="chart.line.downtrend.xyaxis"
                    color={color}
                  />
                ),
              }
            : hiddenTabOptions
        }
      />
      <Tabs.Screen
        name="alerts"
        options={{
          title: "Alerts",
          tabBarIcon: ({ color }) => (
            <IconSymbol size={23} name="bell.fill" color={color} />
          ),
          tabBarBadge: alertBadgeCount > 0 ? alertBadgeCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: colors.errorText,
            color: colors.background,
            fontSize: 11,
          },
        }}
      />
      <Tabs.Screen
        name="rates"
        options={
          isWide
            ? {
                title: "Rates",
                tabBarIcon: ({ color }) => (
                  <IconSymbol
                    size={24}
                    name="dollarsign.circle.fill"
                    color={color}
                  />
                ),
              }
            : hiddenTabOptions
        }
      />
      <Tabs.Screen
        name="settings"
        options={
          isWide
            ? {
                title: "Settings",
                tabBarIcon: ({ color }) => (
                  <IconSymbol size={24} name="gearshape.fill" color={color} />
                ),
              }
            : hiddenTabOptions
        }
      />
    </Tabs>
  );
}
