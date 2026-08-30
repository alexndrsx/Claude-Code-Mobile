"use client";

import { formatMoneyCompact } from "@/lib/currency";
import type { Valuation } from "@/lib/types";

/**
 * Lightweight SVG line chart for a car's value history. Purpose-built and
 * tiny instead of pulling in a charting library.
 */
export function PriceHistoryChart({
  valuations,
  purchasePrice,
  height = 160,
}: {
  valuations: Valuation[];
  purchasePrice?: number | null;
  height?: number;
}) {
  if (valuations.length < 2) return null;
  const sorted = [...valuations].sort((a, b) =>
    a.recorded_at.localeCompare(b.recorded_at),
  );
  const width = 340;
  const padX = 8;
  const padY = 18;
  const values = sorted.map((v) => v.value);
  const allValues =
    purchasePrice != null ? [...values, purchasePrice] : values;
  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const range = max - min || 1;
  const t0 = new Date(sorted[0].recorded_at).getTime();
  const t1 = new Date(sorted[sorted.length - 1].recorded_at).getTime();
  const tRange = t1 - t0 || 1;

  const x = (v: Valuation) =>
    padX + ((new Date(v.recorded_at).getTime() - t0) / tRange) * (width - padX * 2);
  const y = (val: number) =>
    height - padY - ((val - min) / range) * (height - padY * 2);

  const points = sorted.map((v) => `${x(v).toFixed(1)},${y(v.value).toFixed(1)}`);
  const linePath = `M ${points.join(" L ")}`;
  const areaPath = `${linePath} L ${x(sorted[sorted.length - 1]).toFixed(1)},${height - padY} L ${x(sorted[0]).toFixed(1)},${height - padY} Z`;

  const last = sorted[sorted.length - 1];
  const rising = sorted.length > 1 && last.value >= sorted[0].value;
  const lineColour = rising ? "var(--success)" : "var(--danger)";

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      role="img"
      aria-label={`Value history from ${formatMoneyCompact(sorted[0].value)} to ${formatMoneyCompact(last.value)}`}
    >
      <defs>
        <linearGradient id="phc-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={lineColour} stopOpacity="0.25" />
          <stop offset="100%" stopColor={lineColour} stopOpacity="0" />
        </linearGradient>
      </defs>
      {purchasePrice != null && (
        <line
          x1={padX}
          x2={width - padX}
          y1={y(purchasePrice)}
          y2={y(purchasePrice)}
          stroke="var(--faint)"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
      )}
      <path d={areaPath} fill="url(#phc-fill)" />
      <path
        d={linePath}
        fill="none"
        stroke={lineColour}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {sorted.map((v, i) => (
        <circle
          key={v.id}
          cx={x(v)}
          cy={y(v.value)}
          r={i === sorted.length - 1 ? 4 : 2}
          fill={i === sorted.length - 1 ? lineColour : "var(--surface)"}
          stroke={lineColour}
          strokeWidth={i === sorted.length - 1 ? 0 : 1.5}
        />
      ))}
      <text
        x={padX}
        y={12}
        fontSize="11"
        fill="var(--muted)"
        fontFamily="inherit"
      >
        {formatMoneyCompact(max)}
      </text>
      <text
        x={padX}
        y={height - 4}
        fontSize="11"
        fill="var(--muted)"
        fontFamily="inherit"
      >
        {formatMoneyCompact(min)}
      </text>
    </svg>
  );
}
