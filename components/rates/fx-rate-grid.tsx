import { Platform, Text, useWindowDimensions, View } from "react-native";
import { EXCHANGE_RATES } from "@shared/currency";
import { useColors } from "@/hooks/use-colors";
import { FxRateRow } from "./fx-rate-row";
import { FxSparklineCard } from "./fx-sparkline-card";

const CURRENCIES = [
  "USD", "EUR", "GBP", "MYR", "AUD", "NZD",
  "CAD", "ZAR", "THB", "SGD", "HKD", "AED",
];

interface FxRateGridProps {
  currentRates: Record<string, number>;
  history: Record<string, (number | null)[]>;
  change: Record<string, number | null>;
}

export function FxRateGrid({ currentRates, history, change }: FxRateGridProps) {
  const currencies = CURRENCIES;
  const { width } = useWindowDimensions();
  const colors = useColors();
  // Before the first two FX points, every row would show a dash and an empty
  // sparkline column. Hide the whole column and explain it once instead. If
  // there is no history at all, the screen already has a fuller explanation.
  const showChange = currencies.some((code) => change[code] != null);
  const hasAnyHistory = Object.values(history).some(
    (points) => points.length > 0,
  );
  const showHistoryNote = !showChange && hasAnyHistory;

  // Phones get one compact row per currency; a 2-column card grid at 320–390px
  // squeezed both the rate and the sparkline and made 12 currencies a long,
  // repetitive scroll. Tablets and desktop keep the card grid.
  if (width < 600) {
    return (
      <View accessibilityLabel="Exchange rates list" style={{ gap: 8 }}>
        {showHistoryNote && (
          <Text style={{ color: colors.muted, fontSize: 12, paddingHorizontal: 4 }}>
            Change history starts after the first hourly update.
          </Text>
        )}
        {currencies.map((code) => (
          <FxRateRow
            key={code}
            currency={code}
            rate={currentRates[code] ?? EXCHANGE_RATES[code] ?? 1}
            change={change[code] ?? null}
            history={history[code] ?? []}
            showChange={showChange}
          />
        ))}
      </View>
    );
  }

  const columns =
    Platform.OS === "web" && width >= 1200
      ? 4
      : Platform.OS === "web" && width >= 760
        ? 3
        : 2;

  const rows: string[][] = [];
  for (let i = 0; i < currencies.length; i += columns) {
    rows.push(currencies.slice(i, i + columns));
  }

  return (
    <View accessibilityLabel="Exchange rates grid" style={{ gap: 8 }}>
      {showHistoryNote && (
        <Text style={{ color: colors.muted, fontSize: 12, paddingHorizontal: 4 }}>
          Change history starts after the first hourly update.
        </Text>
      )}
      {rows.map((row, ri) => (
        <View key={ri} style={{ flexDirection: "row", gap: 8 }}>
          {row.map((code) => (
            <FxSparklineCard
              key={code}
              currency={code}
              rate={currentRates[code] ?? EXCHANGE_RATES[code] ?? 1}
              // Pass null through: the card renders "No history" for a window
              // with fewer than two valid points. Coercing to 0 claimed
              // measured stability where nothing was measured.
              change={change[code] ?? null}
              history={history[code] ?? []}
              showChange={showChange}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
