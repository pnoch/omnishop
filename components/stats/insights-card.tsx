import { memo, useMemo } from "react";
import { Text, View } from "react-native";
import { Card } from "@/components/ui/card";
import { useColors } from "@/hooks/use-colors";
import type { ProductInsightsResult } from "@/lib/product-insights";

export const InsightsCard = memo(function InsightsCard({ result }: { result: ProductInsightsResult }) {
  const colors = useColors();
  const lows = useMemo(
    () => result.products.filter((p) => p.atAllTimeLow).slice(0, 3),
    [result.products],
  );

  return (
    <Card style={{ marginHorizontal: 16, marginBottom: 12 }}>
      <Text style={{ color: colors.muted, fontSize: 13, marginBottom: 8 }}>
        Product Insights
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text
            style={{ color: colors.successText, fontSize: 18, fontWeight: "700" }}
          >
            {result.allTimeLows}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 11 }}>
            At all-time low
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text
            style={{ color: colors.primaryText, fontSize: 18, fontWeight: "700" }}
          >
            {result.droppingCount}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 11 }}>Dropping now</Text>
        </View>
        <View
          style={{ flex: 1 }}
          accessibilityLabel={`Volatility Low ${result.volatility.low}, Medium ${result.volatility.medium}, High ${result.volatility.high}`}
          accessibilityRole="text"
        >
          <View style={{ flexDirection: "row", gap: 8 }}>
            {[
              { key: "low", label: "low", value: result.volatility.low },
              { key: "med", label: "med", value: result.volatility.medium },
              { key: "high", label: "high", value: result.volatility.high },
            ].map((item) => (
              <View key={item.key}>
                <Text
                  style={{
                    color: colors.foreground,
                    fontSize: 14,
                    fontWeight: "700",
                  }}
                >
                  {item.value}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>
                  {item.label}
                </Text>
              </View>
            ))}
          </View>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>
            Volatility
          </Text>
        </View>
      </View>
      {lows.length > 0 && (
        <View style={{ marginTop: 10 }}>
          {lows.map((p) => (
            <Text
              key={p.productId}
              style={{
                color: colors.successText,
                fontSize: 12,
                paddingVertical: 2,
              }}
              numberOfLines={1}
            >
              {p.name} is at its all-time low
            </Text>
          ))}
          {result.allTimeLows > lows.length && (
            <Text style={{ color: colors.muted, fontSize: 12, paddingVertical: 2 }}>
              +{result.allTimeLows - lows.length} more at all-time low
            </Text>
          )}
        </View>
      )}
    </Card>
  );
});
InsightsCard.displayName = "InsightsCard";
