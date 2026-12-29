import { log } from "@shared/log";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  View,
  Platform,
  ActivityIndicator,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";

import { ScreenContainer } from "@/components/screen-container";
import { PageHeader } from "@/components/ui/page-header";
import { goBackOrHome } from "@/lib/navigation";
import { PaywallScreen } from "@/components/paywall/paywall-screen";
import { useAuth } from "@/hooks/use-auth";
import { useSettings } from "@/lib/settings-provider";
import { useColors } from "@/hooks/use-colors";
import { useEntitlements } from "@/hooks/use-entitlements";
import { useServerConfig } from "@/hooks/use-server-config";
import { track } from "@/lib/telemetry";
import { getWatchlist } from "@/lib/storage";
import { maybeRefreshFxRates } from "@/lib/fx";
import { AppSettings, Product } from "@/lib/types";
import { showAlert } from "@/lib/alert";
import { sendTestNotification } from "@/lib/notifications";
import {
  checkPriceDropsNow,
  registerPriceCheckTask,
  syncBackgroundTasks,
} from "@/lib/background-price-check";
import { useMonitoringHealth } from "@/hooks/use-monitoring-health";
import { disableBackgroundService } from "@/lib/background-service";

import { ConnectionSection } from "@/components/settings/connection-section";
import { AccountSection } from "@/components/settings/account-section";
import { DeviceManagementSection } from "@/components/settings/device-management-section";
import { DataSection } from "@/components/settings/data-section";
import { NotificationsSection } from "@/components/settings/notifications-section";
import { ScraperStatusSection } from "@/components/settings/scraper-status-section";
import { LlmSettingsSection } from "@/components/settings/llm-settings-section";
import { AboutSection } from "@/components/settings/about-section";
import { SiteSessionsSection } from "@/components/settings/site-sessions-section";
import { BackgroundRefreshSection } from "@/components/settings/background-refresh-section";
import {
  DisplaySection,
  LocationSection,
} from "@/components/settings/display-section";
import { MonitoringSection } from "@/components/settings/monitoring-section";
import { CollaborativeWatchlistSection } from "@/components/settings/collaborative-watchlist-section";
import { ProSection } from "@/components/settings/pro-section";
import { useSettingsSync } from "@/hooks/use-settings-sync";
import { LoginModal } from "@/components/settings/login-modal";
import { SectionHeader } from "@/components/settings/section-header";
import { SettingsNav } from "@/components/settings/settings-nav";
import {
  parseSection,
  sectionAt,
  type SectionOffsets,
  type SettingsSectionKey,
} from "@/components/settings/navigation";

function SettingsAnchor({
  name,
  onMeasure,
  children,
}: {
  name: SettingsSectionKey;
  onMeasure: (key: SettingsSectionKey, event: LayoutChangeEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <View
      nativeID={`settings-${name}`}
      tabIndex={Platform.OS === "web" ? -1 : undefined}
      onLayout={(event) => onMeasure(name, event)}
    >
      {children}
    </View>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const wide = Platform.OS === "web" && windowWidth >= 960;
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { configured } = useServerConfig();
  const {
    settings,
    loading: settingsLoading,
    updateSetting: saveSetting,
    refresh: refreshSettings,
  } = useSettings();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const sectionOffsets = useRef<SectionOffsets>({});
  const params = useLocalSearchParams<{ section?: string }>();
  const rawSection = Array.isArray(params.section)
    ? params.section[0]
    : params.section;
  const requestedSection = parseSection(rawSection);
  const [activeSection, setActiveSection] =
    useState<SettingsSectionKey>("account");
  const [webNotificationHint, setWebNotificationHint] = useState<string | null>(
    null,
  );
  const [products, setProducts] = useState<Product[]>([]);
  const { user, isAuthenticated, logout, login, register } = useAuth();
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [watchlistLoading, setWatchlistLoading] = useState(true);
  const loading = settingsLoading || watchlistLoading;
  const [reenabling, setReenabling] = useState(false);
  const { isPro } = useEntitlements();
  const [paywallVisible, setPaywallVisible] = useState(false);
  const { health: monitoring, refresh: refreshMonitoring } =
    useMonitoringHealth();
  const { syncMeta, syncing, syncStatus, handleSyncNow } = useSettingsSync(
    isAuthenticated,
    configured,
  );

  const openPaywall = useCallback(() => {
    track("paywall_shown");
    setPaywallVisible(true);
  }, []);

  const handleSignIn = useCallback(() => {
    if (Platform.OS !== "web")
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setShowLoginModal(true);
  }, []);

  const reloadData = useCallback(async () => {
    try {
      const [, p] = await Promise.all([refreshSettings(), getWatchlist()]);
      setProducts(p);
    } catch (e) {
      log.error("[Settings] reload failed", e);
    }
  }, [refreshSettings]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const p = await getWatchlist();
        if (!cancelled) setProducts(p);
      } catch (e) {
        log.error("[Settings] load failed", e);
      } finally {
        if (!cancelled) setWatchlistLoading(false);
      }
      void maybeRefreshFxRates().catch(() => {});
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateSetting = useCallback(
    async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      try {
        await saveSetting(key, value);
        if (
          key === "checkInterval" &&
          (value as AppSettings["checkInterval"]) === "manual"
        ) {
          await saveSetting("backgroundServiceEnabled", false);
          await disableBackgroundService();
        }
        if (Platform.OS !== "web")
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        if (Platform.OS !== "web")
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showAlert(
          "Failed to save",
          "Could not save setting. Please try again.",
        );
        return;
      }
      if (key === "checkInterval") {
        void syncBackgroundTasks();
      }
    },
    [saveSetting],
  );

  const handleTestNotification = useCallback(async () => {
    if (Platform.OS !== "web")
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const sent = await sendTestNotification();
    if (!sent) {
      showAlert(
        "Permission Required",
        "Please enable notifications in your device settings to receive stock and price alerts.",
        [{ text: "OK" }],
      );
    }
  }, []);

  const handleReenableDistributor = useCallback(
    async (distributorId: string) => {
      if (reenabling) return;
      if (Platform.OS !== "web")
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setReenabling(true);
      try {
        // Only clear the circuit breaker so the next price check attempts the
        // fetch again. Do NOT stamp lastChecked here: that field means "last
        // successful check" (refresh-listing.ts writes it only on a successful
        // parse), so stamping it made a Failed distributor show "OK / Last
        // checked: today" with no prices actually fetched.
        const { clearDistributorBreaker } =
          await import("@/lib/scrapers/breaker-clear");
        await clearDistributorBreaker(distributorId);
      } catch (e) {
        log.error("[Settings] handleReenableDistributor failed", e);
        showAlert(
          "Failed",
          "Could not re-enable distributor. Please try again.",
        );
      } finally {
        setReenabling(false);
      }
    },
    [reenabling],
  );

  const handleReenableMonitoring = useCallback(async () => {
    if (Platform.OS !== "web")
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await registerPriceCheckTask();
      // A stale task is already registered; re-registering won't refresh the
      // last-run timestamp, so run a foreground check to clear `stale`.
      if (monitoring.status === "stale") {
        await checkPriceDropsNow();
      }
      await refreshMonitoring();
    } catch (e) {
      log.error("[Settings] handleReenableMonitoring failed", e);
      showAlert(
        "Failed",
        "Could not re-enable background monitoring. Please try again.",
      );
    }
  }, [refreshMonitoring, monitoring.status]);

  const regions = [
    "Asia-Pacific",
    "Europe",
    "North America",
    "Middle East",
    "Africa",
  ];
  const intervals = [
    { value: "manual", label: "Manual only" },
    { value: "hourly", label: "Every hour" },
    { value: "daily", label: "Once a day" },
  ];

  const jumpToSection = useCallback(
    (key: SettingsSectionKey, animated = true) => {
      const offset = sectionOffsets.current[key];
      if (offset == null) return;
      if (Platform.OS === "web") {
        document
          .getElementById(`settings-${key}`)
          ?.focus({ preventScroll: true });
      }
      scrollRef.current?.scrollTo({ y: Math.max(0, offset - 8), animated });
      setActiveSection(key);
    },
    [],
  );

  const pendingJump = useRef(requestedSection);
  const measureSection = useCallback(
    (key: SettingsSectionKey, event: LayoutChangeEvent) => {
      sectionOffsets.current[key] = event.nativeEvent.layout.y;
      if (key === requestedSection && pendingJump.current === key) {
        pendingJump.current = null;
        requestAnimationFrame(() => jumpToSection(key, false));
      }
    },
    [requestedSection, jumpToSection],
  );

  useEffect(() => {
    if (
      loading ||
      !requestedSection ||
      sectionOffsets.current[requestedSection] == null
    ) {
      pendingJump.current = requestedSection;
      return;
    }
    pendingJump.current = null;
    jumpToSection(requestedSection, false);
  }, [loading, requestedSection, jumpToSection]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      setActiveSection(
        sectionAt(
          sectionOffsets.current,
          event.nativeEvent.contentOffset.y + 24,
        ),
      );
    },
    [],
  );

  if (loading) {
    return (
      <ScreenContainer>
        <View
          style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
        >
          <ActivityIndicator size="large" color={colors.primaryText} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <PageHeader
        title="Settings"
        onBack={wide ? undefined : () => goBackOrHome(router)}
        actions={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exchange rates"
            onPress={() => router.push("/(tabs)/rates")}
            style={{
              minHeight: 44,
              paddingHorizontal: 14,
              borderRadius: 24,
              justifyContent: "center",
              backgroundColor: colors.primary + "16",
            }}
          >
            <Text
              style={{
                color: colors.primaryText,
                fontWeight: "700",
                fontSize: 14,
              }}
            >
              {settings.displayCurrency} · Rates
            </Text>
          </Pressable>
        }
      />
      <SettingsNav active={activeSection} onJump={jumpToSection} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        ref={scrollRef}
        showsVerticalScrollIndicator={true}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingBottom: 96 + insets.bottom,
          width: "100%",
          maxWidth: 860,
          alignSelf: "center",
        }}
      >
        <SettingsAnchor name="account" onMeasure={measureSection}>
          {configured ? (
            <>
              <AccountSection
                isAuthenticated={isAuthenticated}
                user={user}
                syncMeta={syncMeta}
                syncing={syncing}
                onSyncNow={handleSyncNow}
                onSignOut={logout}
                onSignIn={handleSignIn}
                syncStatus={syncStatus}
              />

              <DeviceManagementSection
                user={user}
                isAuthenticated={isAuthenticated}
                colors={colors}
              />
            </>
          ) : (
            <View style={{ marginHorizontal: 16, marginTop: 8, gap: 6 }}>
              <Text
                style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}
              >
                Sign-in and cross-device sync need a server URL. Prices still
                work locally.
              </Text>
              <Pressable
                onPress={() => jumpToSection("connection")}
                accessibilityRole="button"
                accessibilityLabel="Open the connection settings"
                style={{ minHeight: 44, justifyContent: "center" }}
              >
                <Text
                  style={{
                    color: colors.primaryText,
                    fontSize: 13,
                    fontWeight: "600",
                  }}
                >
                  Set it in Connection
                </Text>
              </Pressable>
            </View>
          )}
        </SettingsAnchor>

        <SettingsAnchor name="connection" onMeasure={measureSection}>
          <ConnectionSection />
        </SettingsAnchor>

        <SettingsAnchor name="shipping" onMeasure={measureSection}>
          <LocationSection settings={settings} updateSetting={updateSetting} />
        </SettingsAnchor>

        <SettingsAnchor name="monitoring" onMeasure={measureSection}>
          <MonitoringSection
            settings={settings}
            updateSetting={updateSetting}
            regions={regions}
            intervals={intervals}
          />
        </SettingsAnchor>
        <SettingsAnchor name="notifications" onMeasure={measureSection}>
          <NotificationsSection
            key={`${user?.id ?? "local"}|${settings.alertWebhookUrl ?? ""}`}
            settings={settings}
            updateSetting={updateSetting}
            onTestNotification={handleTestNotification}
            webNotificationHint={webNotificationHint}
            setWebNotificationHint={setWebNotificationHint}
          />
        </SettingsAnchor>

        {Platform.OS === "android" && (
          <>
            <SectionHeader title="Background Refresh" />
            <BackgroundRefreshSection
              settings={settings}
              updateSetting={updateSetting}
              isPro={isPro}
              openPaywall={openPaywall}
              monitoring={monitoring}
              onReenableMonitoring={handleReenableMonitoring}
            />
          </>
        )}

        <SettingsAnchor name="display" onMeasure={measureSection}>
          <DisplaySection settings={settings} updateSetting={updateSetting} />
        </SettingsAnchor>

        <SettingsAnchor name="advanced" onMeasure={measureSection}>
          <SectionHeader title="Advanced" />
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 8,
              marginHorizontal: 16,
            }}
          >
            {(
              [
                ["data", "Data & backup"],
                ["about", "About & reset"],
              ] as const
            ).map(([key, label]) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                onPress={() => jumpToSection(key)}
                style={{
                  minHeight: 44,
                  justifyContent: "center",
                  paddingHorizontal: 14,
                  borderRadius: 22,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text
                  style={{
                    color: colors.primaryText,
                    fontSize: 13,
                    fontWeight: "600",
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
          <ScraperStatusSection
            products={products}
            onReenableDistributor={handleReenableDistributor}
          />
          <LlmSettingsSection
            key={`${user?.id ?? "local"}|${settings.llmApiKey ?? ""}|${settings.llmModel ?? ""}|${settings.llmOllamaUrl ?? ""}`}
            settings={settings}
            onUpdate={updateSetting}
          />

          <CollaborativeWatchlistSection
            isAuthenticated={isAuthenticated}
            onSignIn={handleSignIn}
          />

          <ProSection onUpgrade={openPaywall} />
        </SettingsAnchor>

        <SettingsAnchor name="data" onMeasure={measureSection}>
          <DataSection />
        </SettingsAnchor>

        <SettingsAnchor name="about" onMeasure={measureSection}>
          <SectionHeader title="About" />
          <AboutSection onDataCleared={reloadData} />
          <SiteSessionsSection />
        </SettingsAnchor>
      </ScrollView>

      <PaywallScreen
        visible={paywallVisible}
        onClose={() => setPaywallVisible(false)}
      />

      <LoginModal
        visible={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onLogin={login}
        onRegister={register}
      />
    </ScreenContainer>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/route-error-boundary";
