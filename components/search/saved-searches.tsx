import { Pressable, Text, View } from "react-native";
import { useColors } from "@/hooks/use-colors";
import {
  savedSearchLabel,
  type SavedSearch,
} from "@/lib/saved-searches";

export function SavedSearches({
  searches,
  message,
  onSelect,
  onRemove,
}: {
  searches: SavedSearch[];
  message?: string;
  onSelect: (search: SavedSearch) => void;
  onRemove: (id: string) => void;
}) {
  const c = useColors();
  if (searches.length === 0 && !message) return null;
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 10, gap: 6 }}>
      {searches.length > 0 && (
        <Text style={{ color: c.muted, fontSize: 12 }}>Saved searches</Text>
      )}
      {searches.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {searches.map((saved) => {
            const label = savedSearchLabel(saved);
            return (
              <View
                key={saved.id}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  maxWidth: "100%",
                  borderWidth: 1,
                  borderColor: c.border,
                  borderRadius: 12,
                  backgroundColor: c.surface,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Run saved search ${label}`}
                  onPress={() => onSelect(saved)}
                  style={{
                    minHeight: 44,
                    justifyContent: "center",
                    paddingLeft: 12,
                    paddingRight: 6,
                    flexShrink: 1,
                    maxWidth: 260,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{ color: c.primaryText, fontWeight: "600" }}
                  >
                    {label}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove saved search ${label}`}
                  onPress={() => onRemove(saved.id)}
                  style={{
                    minWidth: 44,
                    minHeight: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: c.muted, fontSize: 18 }}>×</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
      {!!message && (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: c.muted, fontSize: 12 }}
        >
          {message}
        </Text>
      )}
    </View>
  );
}
