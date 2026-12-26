import { Text, View } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import { useColors } from "@/hooks/use-colors";
import { buildSparklinePoints, formatFxRate } from "./fx-display";

interface FxSparklineCardProps {
  currency: string;
  rate: number;
  change: number | null;
  history: (number | null)[];
}

export function FxSparklineCard({
  currency,
  rate,
  change,
  history,
  showChange = true,
}: FxSparklineCardProps & { showChange?: boolean }) {
  const colors = useColors();
  // `change === null` means the selected window holds fewer than two valid
  // points (getFxWindowChange). Rendering 0.00% there claimed measured
  // stability where nothing was measured.
  const changeColor = change === null ? colors.muted : change > 0 ? colors.success : change < 0 ? colors.error : colors.muted;

  const sparklinePoints = buildSparklinePoints(history);

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 12,
        flex: 1,
        minWidth: 0,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={{ color: colors.foreground, fontWeight: "700", fontSize: 14 }}>
          {currency}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 10 }}>per 1 USD</Text>
      </View>
      <Text style={{ color: colors.foreground, fontSize: 18, fontWeight: "600", marginTop: 4 }}>
        {formatFxRate(rate)}
      </Text>
      {showChange && (
        <>
          <Text style={{ color: changeColor, fontSize: 12, fontWeight: "600", marginTop: 2 }}>
            {change === null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(2)}%`}
          </Text>
          {sparklinePoints ? (
            <Svg width={60} height={24} style={{ marginTop: 6 }}>
              <Polyline
                points={sparklinePoints}
                fill="none"
                stroke={colors.primary}
                strokeWidth={1.5}
              />
            </Svg>
          ) : (
            <View style={{ height: 24, marginTop: 6 }} />
          )}
        </>
      )}
    </View>
  );
}