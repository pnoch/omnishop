import { useCallback, useState } from "react";
import {
  ScrollView,
  Text,
  View,
  TouchableOpacity,
  Platform,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";

import { ScreenContainer } from "@/components/screen-container";
import { PageHeader } from "@/components/ui/page-header";
import { useColors } from "@/hooks/use-colors";
import { getWatchlist, getSettings } from "@/lib/storage";
import { getDistributorById } from "@shared/distributors";
import {
  analyzeDistributors,
  DistributorAnalysis,
} from "@/lib/distributor-analysis";
import { formatPrice } from "@shared/currency";
import { distributorAnalysisToCsv } from "@/lib/csv";
import { exportCsvFile } from "@/lib/csv-export";
import { showAlert } from "@/lib/alert";
import { goBackOrHome } from "@/lib/navigation";
import { EmptyStateView } from "@/components/ui/empty-state-view";
import { SkeletonList } from "@/components/ui/skeleton";

export default function DistributorAnalysisScreen() {
  const colors = useColors();
  const router = useRouter();
  const [analysis, setAnalysis] = useState<DistributorAnalysis[]>([]);
  const [displayCurrency, setDisplayCurrency] = useState("USD");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const watchlist = await getWatchlist();
      const settings = await getSettings();
      const currency = settings?.displayCurrency ?? "USD";
      setDisplayCurrency(currency);
      setAnalysis(analyzeDistributors(watchlist, currency));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const handleExport = useCallback(async () => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      if (analysis.length === 0) {
        showAlert("Nothing to export", "Add a product to your watchlist first.");
        return;
      }
      // Export the analysis itself (coverage/avg/total per distributor), not
      // the watchlist listing rows.
      const csv = distributorAnalysisToCsv(analysis, displayCurrency);
      // Shared helper: web downloads a .csv file, native writes it to the cache
      // dir and opens the share sheet. The previous text-share path only sent
      // the CSV as a message, so the recipient got text instead of a file.
      const ok = await exportCsvFile(csv, `distributor-analysis-${new Date().toISOString().slice(0, 10)}.csv`);
      if (!ok) {
        showAlert("Export unavailable", "We couldn't export the analysis on this device.");
        return;
      }
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showAlert("Exported", "The distributor analysis CSV has been created.");
    } catch (e) {
      showAlert("Export failed", e instanceof Error ? e.message : "Couldn't export the analysis.");
    }
  }, [analysis, displayCurrency]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  return (
    <ScreenContainer>
      <PageHeader
        title="Distributor Analysis"
        onBack={() => {
          if (Platform.OS !== "web")
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          goBackOrHome(router, "/(tabs)/watchlist");
        }}
        actions={
          analysis.length > 0 ? (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleExport}
              style={{
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 20,
                paddingHorizontal: 12,
                paddingVertical: 6,
                minHeight: 44,
                justifyContent: "center",
              }}
              accessibilityLabel="Export CSV"
              accessibilityRole="button"
            >
              <Text style={{ color: colors.primaryText, fontSize: 13, fontWeight: "600" }}>
                Export CSV
              </Text>
            </TouchableOpacity>
          ) : undefined
        }
      />

      {loading ? (
        <SkeletonList count={4} />
      ) : error ? (
        <EmptyStateView
          icon="exclamationmark.triangle"
          title="Failed to load analysis"
          subtitle={error}
          ctaLabel="Retry"
          onCtaPress={() => {
            if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            loadData();
          }}
          secondaryLabel="Browse Products"
          onSecondaryPress={() => {
            if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push("/search");
          }}
        />
      ) : analysis.length === 0 ? (
        <EmptyStateView
          icon="chart.bar.fill"
          title="No distributor data yet"
          subtitle="Add a few products to your watchlist to compare coverage and average prices across distributors."
          ctaLabel="Browse Products"
          onCtaPress={() => {
            if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.push("/search");
          }}
          secondaryLabel="Try Again"
          onSecondaryPress={() => {
            if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            loadData();
          }}
        />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        >
          <View
            style={{
              marginTop: 4,
              borderRadius: 16,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              overflow: "hidden",
            }}
          >
          {analysis.map((a, idx) => {
            const distrib = getDistributorById(a.distributorId);
            return (
              <View
                key={a.distributorId}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingVertical: 12,
                  paddingHorizontal: 14,
                  borderBottomWidth: idx === analysis.length - 1 ? 0 : 1,
                  borderBottomColor: colors.border,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: colors.foreground,
                      fontWeight: "500",
                      fontSize: 14,
                    }}
                  >
                    {`${distrib?.countryCode ?? ""} ${distrib?.name ?? a.distributorId}`.trim()}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    {a.coverage} product{a.coverage !== 1 ? "s" : ""} · avg{" "}
                    {formatPrice(a.averagePrice, displayCurrency)} (incl. tax)
                  </Text>
                </View>
                <Text
                  style={{
                    color: colors.primaryText,
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  {formatPrice(a.totalCost, displayCurrency)}
                </Text>
              </View>
            );
          })}
          </View>
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

export { RouteErrorBoundary as ErrorBoundary } from "@/components/route-error-boundary";
