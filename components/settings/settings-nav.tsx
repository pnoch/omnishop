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

import { groups, groupFor, type SettingsSectionKey } from "./navigation";

export function SettingsNav({
  active,
  onJump,
}: {
  active: SettingsSectionKey;
  onJump: (key: SettingsSectionKey) => void;
}) {
  const selectedGroup = groupFor(active).key;
  const colors = useColors();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef<Partial<Record<SettingsSectionKey, number>>>({});
  const [viewportWidth, setViewportWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const [scrollX, setScrollX] = useState(0);
  const canScrollRight =
    viewportWidth > 0 &&
    contentWidth > viewportWidth &&
    scrollX + viewportWidth < contentWidth - 2;

  useEffect(() => {
    const x = offsets.current[selectedGroup];
    if (x == null) return;
    scrollRef.current?.scrollTo({ x: Math.max(0, x - 16), animated: true });
  }, [selectedGroup, contentWidth]);

  return (
    <View
      style={{
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.background,
        width: "100%",
        maxWidth: 860,
        alignSelf: "center",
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
            paddingVertical: 5,
            gap: 6,
          }}
          accessibilityLabel="Settings sections"
        >
          {groups.map((link) => {
            const selected = link.key === selectedGroup;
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
                  borderColor: selected ? colors.foreground : colors.border,
                  backgroundColor: selected
                    ? colors.foreground
                    : colors.surface,
                }}
              >
                <Text
                  style={{
                    color: selected ? colors.background : colors.foreground,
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
        {(canScrollRight || scrollX > 2) && (
          <TouchableOpacity
            activeOpacity={0.8}
            accessibilityLabel={
              canScrollRight
                ? "More settings sections"
                : "First settings sections"
            }
            accessibilityRole="button"
            onPress={() =>
              scrollRef.current?.scrollTo({
                x: canScrollRight
                  ? Math.min(
                      contentWidth - viewportWidth,
                      scrollX + viewportWidth * 0.8,
                    )
                  : 0,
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
            <IconSymbol
              name={canScrollRight ? "chevron.right" : "chevron.left"}
              size={18}
              color={colors.primaryText}
            />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}
