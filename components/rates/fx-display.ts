/** Shared formatting for the FX grid card and compact row. */
export function formatFxRate(rate: number): string {
  return rate >= 10 ? rate.toFixed(2) : rate >= 1 ? rate.toFixed(3) : rate.toFixed(4);
}

/**
 * SVG polyline points for a sparkline. Fewer than two finite points render no
 * line; a flat series sits on the middle line rather than dividing by zero.
 */
export function buildSparklinePoints(
  history: (number | null)[],
  width = 56,
  height = 24,
): string {
  const filtered = history.filter(
    (value): value is number => value !== null && Number.isFinite(value),
  );
  if (filtered.length < 2) return "";
  const min = Math.min(...filtered);
  const max = Math.max(...filtered);
  const range = max - min;
  const bottom = height - 4;
  const top = 2;
  const middle = height / 2 - 1;
  return filtered
    .map((value, index) => {
      const x = (index / (filtered.length - 1)) * width;
      const y =
        range === 0
          ? middle
          : bottom - ((value - min) / range) * (bottom - top);
      return `${x},${y}`;
    })
    .join(" ");
}
