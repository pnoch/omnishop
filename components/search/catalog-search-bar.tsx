import { useEffect, useState } from "react";
import { TouchableOpacity, TextInput, Keyboard, Animated } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { useReduceMotion } from "@/hooks/use-reduce-motion";
import { IconSymbol } from "@/components/ui/icon-symbol";

interface CatalogSearchBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  onSearchSubmit?: (query: string) => void;
  /** Discover browses the catalog; Add Product looks for a specific part. */
  placeholder?: string;
  inset?: number;
  autoFocus?: boolean;
}

export function CatalogSearchBar({
  query,
  onQueryChange,
  onSearchSubmit,
  inset = 16,
  autoFocus = false,
  placeholder = "Search by model number or brand...",
}: CatalogSearchBarProps) {
  const colors = useColors();
  const reduceMotion = useReduceMotion();
  const [focused, setFocused] = useState(false);
  const borderAnim = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    if (reduceMotion) {
      borderAnim.setValue(focused ? 1 : 0);
      return;
    }
    Animated.timing(borderAnim, {
      toValue: focused ? 1 : 0,
      duration: 150,
      useNativeDriver: false,
    }).start();
  }, [focused, borderAnim, reduceMotion]);

  const borderColor = borderAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.border, colors.primary],
  });

  return (
    <Animated.View
      style={{
        marginHorizontal: inset,
        marginBottom: inset === 0 ? 0 : 16,
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.surface,
        borderRadius: 26,
        borderWidth: 1,
        borderColor,
        paddingLeft: 14,
        paddingRight: query ? 0 : 14,
        minHeight: 48,
        gap: 8,
      }}
    >
      <IconSymbol name="magnifyingglass" size={18} color={colors.muted} />
      <TextInput
        value={query}
        onChangeText={onQueryChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        accessibilityLabel="Catalog search"
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 44,
          color: colors.foreground,
          fontSize: 16,
        }}
        autoFocus={autoFocus}
        returnKeyType="search"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={() => {
          Keyboard.dismiss();
          onSearchSubmit?.(query.trim());
        }}
      />
      {query.length > 0 && (
        <TouchableOpacity
          style={{
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
          }}
          activeOpacity={0.7}
          onPress={() => onQueryChange("")}
          accessibilityLabel="Clear search"
          accessibilityRole="button"
        >
          <IconSymbol name="xmark.circle.fill" size={18} color={colors.muted} />
        </TouchableOpacity>
      )}
    </Animated.View>
  );
}
