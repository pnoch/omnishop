import { formatPrice } from "@shared/currency";
import type {
  SavedSearchChangeSummary,
  SearchChangeStatus,
} from "../../../../lib/saved-search-snapshots";

const labels: Record<SearchChangeStatus, string> = {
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
  if (!summary) return null;
  const changed = summary.changes.filter(
    (change) => change.status !== "unchanged",
  );
  const parts = changedStatuses
    .filter((status) => summary.counts[status] > 0)
    .map(
      (status) =>
        `${summary.counts[status]} ${labels[status].toLowerCase()}`,
    );
  const unchanged = summary.counts.unchanged;
  return (
    <section
      aria-label="Saved search changes"
      className="rounded-xl border border-gray-200 dark:border-gray-700 p-3 space-y-1.5 text-sm"
    >
      <h2 className="font-semibold">
        Saved search checked at {formatTime(summary.checkedAt)}
      </h2>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        {parts.length > 0
          ? `Changes since ${formatTime(summary.previousCheckedAt)}: ${parts.join(" · ")} · ${unchanged} unchanged`
          : `No price or stock changes since ${formatTime(summary.previousCheckedAt)} · ${unchanged} unchanged`}
      </p>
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
          <p key={change.id} className="text-xs">
            {labels[change.status]} · {change.title}
            {price ? ` · ${price}` : ""}
          </p>
        );
      })}
      {changed.length > 8 && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {changed.length - 8} more changed result
          {changed.length - 8 === 1 ? "" : "s"}
        </p>
      )}
    </section>
  );
}
