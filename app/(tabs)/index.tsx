import { log } from "@shared/log";
import { useState, useCallback, useMemo } from "react";
import {
  ScrollView,
  Text,
  View,
  TouchableOpacity,
  RefreshControl,
  Platform,
} from "react-native";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";

import { ScreenContainer } from "@/components/screen-container";
import { useColors } from "@/hooks/use-colors";
import { useSettings } from "@/lib/settings-provider";
import { rearmAlert } from "@/lib/storage";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { useConnection } from "@/hooks/use-connection";
import { useMonitoringHealth } from "@/hooks/use-monitoring-health";
import { useHomeData } from "@/hooks/use-home-data";
import { ActivityHeader, HomeHeader } from "@/components/home/home-header";
import { ShoppingShelves } from "@/components/home/shopping-shelves";
import { NotificationPermissionBanner } from "@/components/alerts/notification-permission-banner";
import { HomeFeed } from "@/components/home/home-feed";
import { HomeLoadingSkeleton } from "@/components/home/home-loading-skeleton";
import { HomeStats } from "@/components/home/home-stats";
import { HomeWatchlistPreview } from "@/components/home/home-watchlist-preview";
import { showAlert } from "@/lib/alert";
import { greetingFor, buildFeedItems } from "@/lib/home-feed";
import { DISTRIBUTORS } from "@shared/distributors";

export default function HomeScreen() {
  const router = useRouter();
  const colors = useColors();
  const connection = useConnection();
  const { health: monitoring } = useMonitoringHealth();
  const [monitoringDismissed, setMonitoringDismissed] = useState(false);
  const { settings } = useSettings();
  const displayCurrency = settings.displayCurrency;

  const {
    watchlist,
    alerts,
    refreshing,
    loaded,
    loadError,
    awaySummary,
    onRefresh,
    loadData,
    retry,
  } = useHomeData(displayCurrency);

  const feedItems = useMemo(
    () =>
      buildFeedItems({
        alerts,
        products: watchlist,
        awaySummary,
        displayCurrency,
      }),
    [alerts, watchlist, awaySummary, displayCurrency],
  );

  const productNames = useMemo(
    () => new Map(watchlist.map((p) => [p.id, p.name] as const)),
    [watchlist],
  );

  const handleViewProduct = useCallback(
    (productId: string) => {
      router.push(`/product/${productId}`);
    },
    [router],
  );

  const handleRearm = useCallback(
    async (alertId: string) => {
      if (Platform.OS !== "web")
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      try {
        await rearmAlert(alertId);
        await loadData();
      } catch (e) {
        log.error("[Home] re-arm failed", e);
        showAlert(
          "Re-arm failed",
          "We couldn't re-arm that alert. Please try again.",
        );
        return;
      }
      if (Platform.OS !== "web")
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    [loadData],
  );

  const greeting = useMemo(() => greetingFor(new Date().getHours()), []);
  const search = () =>
    router.push({ pathname: "/search", params: { focus: "1" } });

  return (
    <ScreenContainer style={{ backgroundColor: colors.surface }}>
      <ScrollView
        showsVerticalScrollIndicator={true}
        contentContainerStyle={{ paddingBottom: 112 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
      >
        <HomeHeader
          onOpenSettings={() => router.push("/(tabs)/settings")}
          onOpenAlerts={() => router.push("/(tabs)/alerts")}
          onAddProduct={search}
          monitoring={monitoring}
          monitoringDismissed={monitoringDismissed}
          onDismissMonitoring={() => setMonitoringDismissed(true)}
        />

        {loaded && !loadError && (
          <ShoppingShelves
            watchlist={watchlist}
            currency={displayCurrency}
            reload={loadData}
            onViewProduct={handleViewProduct}
          />
        )}

        {!loaded ? (
          <HomeLoadingSkeleton />
        ) : loadError ? (
          <View className="px-5">
            <View className="bg-surface rounded-2xl p-6 items-center border border-border">
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  backgroundColor: colors.error + "14",
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 1,
                  borderColor: colors.error + "22",
                }}
              >
                <IconSymbol
                  name="exclamationmark.triangle.fill"
                  size={24}
                  color={colors.errorText}
                />
              </View>
              <Text
                style={{
                  color: colors.foreground,
                  fontWeight: "600",
                  marginTop: 12,
                  textAlign: "center",
                }}
              >
                Couldn&apos;t load watchlist
              </Text>
              <Text
                style={{
                  color: colors.muted,
                  fontSize: 12,
                  marginTop: 4,
                  textAlign: "center",
                }}
              >
                {loadError}
              </Text>
              <TouchableOpacity
                activeOpacity={0.85}
                accessibilityLabel="Retry loading watchlist"
                accessibilityRole="button"
                style={{
                  backgroundColor: colors.primary,
                  borderRadius: 20,
                  paddingHorizontal: 24,
                  paddingVertical: 10,
                  marginTop: 14,
                }}
                onPress={retry}
              >
                <Text style={{ color: "#fff", fontWeight: "600" }}>Retry</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            <ActivityHeader
              greeting={greeting}
              connectionStatus={connection.status}
              onOpenSettings={() => router.push("/(tabs)/settings")}
              onOpenProfile={() => router.push("/you")}
            />
            <NotificationPermissionBanner />
            {watchlist.length === 0 ? (
              <View className="px-5">
                <View className="bg-surface rounded-2xl p-8 items-center border border-border">
                  <Text className="text-foreground font-semibold text-base">
                    Start your watchlist
                  </Text>
                  <Text className="text-muted text-sm text-center mt-1 px-2">
                    Search by model number to track prices and stock across{" "}
                    {DISTRIBUTORS.length} distributors.
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    accessibilityLabel="Add your first product"
                    accessibilityRole="button"
                    style={{
                      backgroundColor: colors.primary,
                      borderRadius: 20,
                      paddingHorizontal: 24,
                      paddingVertical: 12,
                      marginTop: 16,
                    }}
                    onPress={() => {
                      if (Platform.OS !== "web")
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      search();
                    }}
                  >
                    <Text style={{ color: "#fff", fontWeight: "600" }}>
                      Add your first product
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    accessibilityLabel="Pick popular products to track"
                    accessibilityRole="button"
                    style={{
                      borderWidth: 1,
                      borderColor: colors.primary + "44",
                      borderRadius: 20,
                      paddingHorizontal: 20,
                      paddingVertical: 10,
                      minHeight: 44,
                      justifyContent: "center",
                      marginTop: 10,
                    }}
                    onPress={() => {
                      if (Platform.OS !== "web")
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      router.push("/welcome");
                    }}
                  >
                    <Text
                      style={{
                        color: colors.primaryText,
                        fontWeight: "600",
                        fontSize: 13,
                      }}
                    >
                      Pick popular products
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <>
                <HomeStats
                  watchlist={watchlist}
                  alertCount={
                    alerts.filter((alert) => !alert.triggeredAt).length
                  }
                />

                <HomeFeed
                  feedItems={feedItems}
                  productNames={productNames}
                  onViewProduct={handleViewProduct}
                  onRearm={handleRearm}
                />

                <HomeWatchlistPreview
                  watchlist={watchlist}
                  displayCurrency={displayCurrency}
                  onViewProduct={handleViewProduct}
                  onViewAll={() => router.push("/(tabs)/watchlist")}
                />
              </>
            )}
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/route-error-boundary";
