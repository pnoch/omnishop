import { Text, View } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import { useColors } from "@/hooks/use-colors";
import { buildSparklinePoints, formatFxRate } from "./fx-display";

/** One compact currency row for phone widths. */
export function FxRateRow({
  currency,
  rate,
  change,
  history,
}: {
  currency: string;
  rate: number;
  change: number | null;
  history: (number | null)[];
}) {
  const colors = useColors();
  const changeColor =
    change === null
      ? colors.muted
      : change > 0
        ? colors.success
        : change < 0
          ? colors.error
          : colors.muted;
  const rateText = formatFxRate(rate);
  const changeText =
    change === null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(2)}%`;
  const points = buildSparklinePoints(history, 48, 20);

  return (
    <View
      accessibilityLabel={`${currency} ${rateText} per 1 USD, ${changeText}`}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      <View style={{ width: 52 }}>
        <Text
          style={{ color: colors.foreground, fontWeight: "700", fontSize: 14 }}
        >
          {currency}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 10 }}>per 1 USD</Text>
      </View>
      <Text
        style={{
          flex: 1,
          color: colors.foreground,
          fontSize: 16,
          fontWeight: "600",
        }}
      >
        {rateText}
      </Text>
      <Text
        style={{
          width: 64,
          textAlign: "right",
          color: changeColor,
          fontSize: 12,
          fontWeight: "600",
        }}
      >
        {changeText}
      </Text>
      {points ? (
        <Svg width={48} height={20}>
          <Polyline
            points={points}
            fill="none"
            stroke={colors.primary}
            strokeWidth={1.5}
          />
        </Svg>
      ) : (
        <View style={{ width: 48, height: 20 }} />
      )}
    </View>
  );
}
