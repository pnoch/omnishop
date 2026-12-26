import { useEffect, useRef, useState } from "react";
import {
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/use-colors";
import { IconSymbol } from "@/components/ui/icon-symbol";

export type SettingsSectionKey =
  | "connection"
  | "account"
  | "data"
  | "notifications"
  | "display"
  | "shipping"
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
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef<Partial<Record<SettingsSectionKey, number>>>({});
  const [viewportWidth, setViewportWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const [scrollX, setScrollX] = useState(0);
  // Only advertise the hidden chips while there is something to the right;
  // the row has 9 sections but a phone shows four.
  const canScrollRight =
    viewportWidth > 0 &&
    contentWidth > viewportWidth &&
    scrollX + viewportWidth < contentWidth - 2;

  // A deep link can land on a section whose chip is off-screen (Ship to is the
  // sixth link); bring the selected chip into view.
  useEffect(() => {
    if (!active) return;
    const x = offsets.current[active];
    if (x == null) return;
    scrollRef.current?.scrollTo({ x: Math.max(0, x - 16), animated: true });
  }, [active]);

  return (
    <View
      style={{
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.background,
        position: "relative",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <ScrollView
          ref={scrollRef}
          horizontal
          style={{ flex: 1 }}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onLayout={(event) => setViewportWidth(event.nativeEvent.layout.width)}
          onContentSizeChange={(width) => setContentWidth(width)}
          onScroll={(event) => setScrollX(event.nativeEvent.contentOffset.x)}
          contentContainerStyle={{
            paddingLeft: 16,
            paddingRight: 8,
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
              onLayout={(event) => {
                offsets.current[link.key] = event.nativeEvent.layout.x;
              }}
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
        {canScrollRight && (
          <TouchableOpacity
            activeOpacity={0.8}
            accessibilityLabel="More settings sections"
            accessibilityRole="button"
            onPress={() =>
              scrollRef.current?.scrollTo({
                x: Math.min(
                  contentWidth - viewportWidth,
                  scrollX + viewportWidth * 0.8,
                ),
                animated: true,
              })
            }
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              marginLeft: 4,
              marginRight: 8,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <IconSymbol name="chevron.right" size={18} color={colors.primaryText} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}
