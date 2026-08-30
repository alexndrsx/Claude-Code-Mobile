import { formatMoney, formatPercent, percentChange } from "@/lib/currency";
import { TrendDownIcon, TrendUpIcon } from "./ui/Icons";

/** "$12 → $18 (+50%)" style value movement. */
export function ValueChange({
  from,
  to,
  compact = false,
}: {
  from: number | null;
  to: number | null;
  compact?: boolean;
}) {
  if (from === null || to === null) return null;
  const pct = percentChange(from, to);
  const up = to > from;
  const flat = to === from;
  const colour = flat ? "text-muted" : up ? "text-success" : "text-danger";
  return (
    <span className={`inline-flex items-center gap-1.5 ${colour}`}>
      {!flat && (up ? <TrendUpIcon size={15} /> : <TrendDownIcon size={15} />)}
      <span className={compact ? "text-xs" : "text-sm"}>
        {compact ? (
          formatPercent(pct)
        ) : (
          <>
            {formatMoney(from)} → {formatMoney(to)}
            {pct !== null && (
              <span className="ml-1 font-semibold">{formatPercent(pct)}</span>
            )}
          </>
        )}
      </span>
    </span>
  );
}
