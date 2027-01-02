import { Text, View } from "react-native";
import { formatPrice } from "@shared/currency";
import { useColors } from "@/hooks/use-colors";
import type {
  SavedSearchChangeSummary,
  SearchChangeStatus,
} from "@/lib/saved-search-snapshots";

export const searchChangeLabels: Record<SearchChangeStatus, string> = {
  new: "New",
  cheaper: "Cheaper",
  more_expensive: "More expensive",
  sold_out: "Sold out",
  available: "Available again",
  unchanged: "Unchanged",
};

const changedStatuses: SearchChangeStatus[] = [
  "new",
  "cheaper",
  "more_expensive",
  "sold_out",
  "available",
];

function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function SavedSearchChanges({
  summary,
}: {
  summary: SavedSearchChangeSummary | null;
}) {
  const c = useColors();
  if (!summary) return null;
  const changed = summary.changes.filter((change) => change.status !== "unchanged");
  const parts = changedStatuses
    .filter((status) => summary.counts[status] > 0)
    .map(
      (status) =>
        `${summary.counts[status]} ${searchChangeLabels[status].toLowerCase()}`,
    );
  const unchanged = summary.counts.unchanged;
  return (
    <View
      accessibilityLabel="Saved search changes"
      style={{
        marginHorizontal: 16,
        marginBottom: 10,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        gap: 6,
      }}
    >
      <Text style={{ color: c.foreground, fontWeight: "700", fontSize: 14 }}>
        Saved search checked at {formatTime(summary.checkedAt)}
      </Text>
      <Text style={{ color: c.muted, fontSize: 12 }}>
        {parts.length > 0
          ? `Changes since ${formatTime(summary.previousCheckedAt)}: ${parts.join(" · ")} · ${unchanged} unchanged`
          : `No price or stock changes since ${formatTime(summary.previousCheckedAt)} · ${unchanged} unchanged`}
      </Text>
      {changed.slice(0, 8).map((change) => {
        const price =
          change.status === "cheaper" ||
          change.status === "more_expensive"
            ? change.previousPrice !== null && change.currentPrice !== null
              ? `${formatPrice(change.previousPrice, change.currency)} to ${formatPrice(change.currentPrice, change.currency)} ${change.currency}`
              : ""
            : change.status === "sold_out" && change.previousPrice !== null
              ? `Previously ${formatPrice(change.previousPrice, change.currency)} ${change.currency}`
              : change.currentPrice !== null
                ? `${formatPrice(change.currentPrice, change.currency)} ${change.currency}`
                : "";
        return (
          <Text
            key={change.id}
            style={{ color: c.foreground, fontSize: 12 }}
          >
            {searchChangeLabels[change.status]} · {change.title}
            {price ? ` · ${price}` : ""}
          </Text>
        );
      })}
      {changed.length > 8 && (
        <Text style={{ color: c.muted, fontSize: 12 }}>
          {changed.length - 8} more changed result
          {changed.length - 8 === 1 ? "" : "s"}
        </Text>
      )}
    </View>
  );
}
