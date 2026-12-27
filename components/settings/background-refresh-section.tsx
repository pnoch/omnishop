import { useEffect, useRef, useState } from "react";
import { AppState, Pressable, Switch, Text, View } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { IconSymbol } from "@/components/ui/icon-symbol";
import { SettingRow } from "@/components/settings/setting-row";
import { shouldEnforceFreeLimits } from "@/lib/pro-features";
import {
  applyBackgroundServiceToggle,
  backgroundRefreshBlock,
  resumeBackgroundServiceIfGranted,
} from "@/lib/background-service-toggle";
import { formatLastRefreshed } from "@/lib/last-refreshed";
import type { AppSettings } from "@/lib/types";
import type { MonitoringHealth } from "@/lib/monitoring-health";

export function BackgroundRefreshSection({
  settings,
  updateSetting,
  isPro,
  openPaywall,
  monitoring,
  onReenableMonitoring,
}: {
  settings: AppSettings;
  updateSetting: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K],
  ) => Promise<void>;
  isPro: boolean;
  openPaywall: () => void;
  monitoring: MonitoringHealth;
  onReenableMonitoring: () => void;
}) {
  const colors = useColors();
  const block = backgroundRefreshBlock(settings.checkInterval, {
    isPro,
    enforceFreeLimits: shouldEnforceFreeLimits(),
  });
  const proOnly = block === "pro";
  const manual = block === "manual";
  const locked = block !== null;
  const [permissionRequired, setPermissionRequired] = useState(false);
  const [changing, setChanging] = useState(false);
  const resumingRef = useRef(false);

  useEffect(() => {
    if (!permissionRequired || locked) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" || resumingRef.current) return;
      resumingRef.current = true;
      void (async () => {
        try {
          if (!(await resumeBackgroundServiceIfGranted())) return;
          setPermissionRequired(false);
          await updateSetting("backgroundServiceEnabled", true);
        } finally {
          resumingRef.current = false;
        }
      })();
    });
    return () => sub.remove();
  }, [permissionRequired, locked, updateSetting]);

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: 16,
        marginHorizontal: 16,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: "hidden",
      }}
    >
      <Pressable
        onPress={proOnly ? openPaywall : undefined}
        disabled={locked}
        accessibilityLabel={
          proOnly
            ? "Background refresh requires Pro. Tap to upgrade."
            : manual
              ? "Background refresh requires an automatic check interval"
              : "Background refresh"
        }
        accessibilityRole={proOnly ? "button" : undefined}
      >
        <SettingRow
          icon="arrow.clockwise"
          label="Background refresh"
          description={
            manual
              ? "Choose Hourly or Daily under Check Interval to enable background refresh."
              : "Keeps checking prices while the app is closed (shows a persistent notification)." +
                (proOnly ? " (Pro)" : "")
          }
          right={
            <Switch
              hitSlop={12}
              value={!locked && !!settings.backgroundServiceEnabled}
              disabled={locked || changing}
              onValueChange={(value) => {
                if (locked) return;
                setChanging(true);
                void (async () => {
                  try {
                    const result = await applyBackgroundServiceToggle(value);
                    setPermissionRequired(result === "permission-required");
                    await updateSetting("backgroundServiceEnabled", result === "enabled");
                  } finally {
                    setChanging(false);
                  }
                })();
              }}
              trackColor={{
                false: colors.border,
                true: colors.primary + "88",
              }}
              thumbColor={
                settings.backgroundServiceEnabled
                  ? colors.primary
                  : colors.muted
              }
              accessibilityLabel="Enable background refresh"
              accessibilityRole="switch"
            />
          }
        />
      </Pressable>
      {manual && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: colors.warningText, fontSize: 13, paddingHorizontal: 16, paddingBottom: 12 }}
        >
          Background refresh needs an automatic check interval.
        </Text>
      )}
      {permissionRequired && !manual && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: colors.warningText, fontSize: 13, paddingHorizontal: 16, paddingBottom: 12 }}
        >
          Allow display over other apps in Android settings. Background refresh will turn on when you return.
        </Text>
      )}
      {monitoring.status === "ok" && (
        <View
          style={{
            paddingVertical: 10,
            paddingHorizontal: 16,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            {monitoring.lastRunAt != null
              ? `Last checked: ${formatLastRefreshed(
                  new Date(monitoring.lastRunAt).toISOString(),
                )}`
              : "Not yet run"}
          </Text>
        </View>
      )}
      {(monitoring.status === "stopped" || monitoring.status === "stale") && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            paddingVertical: 12,
            paddingHorizontal: 16,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <IconSymbol
            name="exclamationmark.triangle.fill"
            size={18}
            color={colors.warningText}
          />
          <Text style={{ flex: 1, color: colors.foreground, fontSize: 13 }}>
            Background monitoring may have stopped
          </Text>
          <Pressable
            onPress={onReenableMonitoring}
            accessibilityLabel="Re-enable background monitoring"
            accessibilityRole="button"
            style={{
              backgroundColor: colors.warning + "22",
              borderRadius: 10,
              paddingVertical: 6,
              paddingHorizontal: 12,
            }}
          >
            <Text
              style={{
                color: colors.warningText,
                fontSize: 13,
                fontWeight: "600",
              }}
            >
              Re-enable
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
