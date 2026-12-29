import { useCallback, useState } from "react";
import { Animated, Platform, TouchableOpacity } from "react-native";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/use-colors";
import { useReduceMotion } from "@/hooks/use-reduce-motion";
import { IconSymbol } from "@/components/ui/icon-symbol";

export function AlertsFab({
  onPress,
}: {
  onPress: () => void;
}) {
  const colors = useColors();
  const reduceMotion = useReduceMotion();
  const fabScale = useState(() => new Animated.Value(1))[0];

  const handlePressIn = useCallback(() => {
    if (reduceMotion) return;
    Animated.spring(fabScale, {
      toValue: 0.92,
      useNativeDriver: true,
      speed: 50,
      bounciness: 6,
    }).start();
  }, [fabScale, reduceMotion]);

  const handlePressOut = useCallback(() => {
    if (reduceMotion) return;
    Animated.spring(fabScale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 20,
      bounciness: 8,
    }).start();
  }, [fabScale, reduceMotion]);

  return (
    <Animated.View
      style={{
        transform: [{ scale: fabScale }],
      }}
    >
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          if (Platform.OS !== "web")
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onPress();
        }}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={{
          height: 44,
          width: 44,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          borderRadius: 26,
          backgroundColor: colors.primary,
        }}
        accessibilityLabel="Add product to watchlist"
        accessibilityRole="button"
      >
        <IconSymbol name="plus" size={20} color="#fff" />
      </TouchableOpacity>
    </Animated.View>
  );
}
