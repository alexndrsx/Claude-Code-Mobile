/**
 * Minimal horizontal bar chart for the statistics screen.
 * Thin marks with a rounded data-end, no track behind the bar, values in
 * text ink (never in the series colour), tabular numerals.
 */
export function BarChart({
  data,
  maxBars = 8,
}: {
  data: Array<{ label: string; value: number }>;
  maxBars?: number;
}) {
  const bars = data.slice(0, maxBars);
  if (bars.length === 0) return null;
  const max = Math.max(...bars.map((b) => b.value)) || 1;
  return (
    <div className="space-y-2.5">
      {bars.map((b) => (
        <div key={b.label} className="flex items-center gap-3">
          <span className="w-24 shrink-0 truncate text-xs text-muted">
            {b.label}
          </span>
          <div className="flex-1">
            <div
              className="h-3 rounded-r-[4px] bg-accent"
              style={{ width: `${Math.max(2.5, (b.value / max) * 100)}%` }}
            />
          </div>
          <span className="w-8 shrink-0 text-right text-xs font-semibold tabular-nums text-foreground">
            {b.value}
          </span>
        </div>
      ))}
    </div>
  );
}
