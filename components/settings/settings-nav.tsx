import {
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/use-colors";

export type SettingsSectionKey =
  | "connection"
  | "account"
  | "data"
  | "notifications"
  | "display"
  | "monitoring"
  | "advanced"
  | "about";

export interface SettingsSectionLink {
  key: SettingsSectionKey;
  label: string;
}

/**
 * Sticky chip row above the Settings scroll. Settings is long enough that
 * reaching Display or Monitoring meant several full-screen scrolls, and the
 * list grows with each new section.
 */
export function SettingsNav({
  links,
  active,
  onJump,
}: {
  links: SettingsSectionLink[];
  active: SettingsSectionKey | null;
  onJump: (key: SettingsSectionKey) => void;
}) {
  const colors = useColors();
  return (
    <View
      style={{
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.background,
      }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingVertical: 8,
          gap: 8,
        }}
        accessibilityLabel="Settings sections"
      >
        {links.map((link) => {
          const selected = link.key === active;
          return (
            <TouchableOpacity
              key={link.key}
              activeOpacity={0.8}
              onPress={() => {
                if (Platform.OS !== "web")
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onJump(link.key);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Jump to ${link.label}`}
              accessibilityState={{ selected }}
              style={{
                minHeight: 44,
                justifyContent: "center",
                paddingHorizontal: 14,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected ? colors.primary : colors.surface,
              }}
            >
              <Text
                style={{
                  color: selected ? "#fff" : colors.foreground,
                  fontSize: 13,
                  fontWeight: "600",
                }}
                numberOfLines={1}
              >
                {link.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}
