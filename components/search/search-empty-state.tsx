import { Text, View } from "react-native";
import { useColors } from "@/hooks/use-colors";
import { IconSymbol } from "@/components/ui/icon-symbol";

interface SearchEmptyStateProps {
  query: string;
  selectedTagIds: string[];
  message?: { title: string; detail: string };
  /** True when marketplace sections (eBay, Facebook, trending) rendered above. */
  hasMarketplaceResults?: boolean;
}

export function SearchEmptyState({
  query,
  selectedTagIds,
  message,
  hasMarketplaceResults = false,
}: SearchEmptyStateProps) {
  const colors = useColors();

  return (
    <View
      style={{ alignItems: "center", paddingTop: 48, paddingHorizontal: 16 }}
    >
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: colors.primary + "14",
          alignItems: "center",
          justifyContent: "center",
          borderWidth: 1,
          borderColor: colors.primary + "22",
        }}
      >
        <IconSymbol
          name="magnifyingglass"
          size={30}
          color={colors.primaryText}
        />
      </View>
      <Text
        style={{
          color: colors.foreground,
          fontWeight: "600",
          fontSize: 16,
          marginTop: 14,
        }}
      >
        {selectedTagIds.length > 0
          ? "No products match these tags"
          : message
            ? message.title
            : query.trim().length > 0
              ? hasMarketplaceResults
                ? "No catalog matches"
                : `No results for "${query.trim().slice(0, 30)}"`
              : "No results found"}
      </Text>
      <Text
        style={{
          color: colors.muted,
          fontSize: 14,
          textAlign: "center",
          marginTop: 6,
          lineHeight: 20,
        }}
      >
        {selectedTagIds.length > 0
          ? "Try a different tag combination"
          : message
            ? message.detail
            : hasMarketplaceResults
              ? "Search the web, check marketplaces below, or try a different model number"
              : "Try a different model number or brand name"}
      </Text>
      {!message && selectedTagIds.length === 0 && (
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 10,
            marginTop: 16,
            borderWidth: 1,
            borderColor: colors.border,
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
          }}
        >
          <IconSymbol
            name="lightbulb.fill"
            size={16}
            color={colors.warningText}
          />
          <Text
            style={{
              color: colors.muted,
              fontSize: 12,
              flex: 1,
              textAlign: "center",
            }}
          >
            Try searching for RTX 4090, Pi 5, CRS326, or AirPods Max
          </Text>
        </View>
      )}
    </View>
  );
}
