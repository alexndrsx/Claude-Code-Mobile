/** Minimal horizontal bar chart for the statistics screen. */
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
    <div className="space-y-2">
      {bars.map((b) => (
        <div key={b.label} className="flex items-center gap-2">
          <span className="w-28 shrink-0 truncate text-xs text-muted">
            {b.label}
          </span>
          <div className="h-5 flex-1 overflow-hidden rounded-md bg-surface-2">
            <div
              className="h-full rounded-md bg-accent/70"
              style={{ width: `${Math.max(4, (b.value / max) * 100)}%` }}
            />
          </div>
          <span className="w-8 shrink-0 text-right text-xs font-semibold tabular-nums">
            {b.value}
          </span>
        </div>
      ))}
    </div>
  );
}
