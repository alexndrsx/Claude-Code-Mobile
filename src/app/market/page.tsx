"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { ValueChange } from "@/components/ValueChange";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChartIcon } from "@/components/ui/Icons";
import { formatMoney } from "@/lib/currency";
import { cutoffISO } from "@/lib/dates";
import { ownedCollection, valuationsFor } from "@/lib/store/selectors";
import { useVault } from "@/lib/store/vault";
import type { VehicleWithOwnership } from "@/lib/types";

const TIMEFRAMES = [
  { key: "30", label: "30 days", days: 30 },
  { key: "90", label: "90 days", days: 90 },
  { key: "365", label: "1 year", days: 365 },
  { key: "all", label: "All time", days: null },
] as const;

type TimeframeKey = (typeof TIMEFRAMES)[number]["key"];

interface Movement {
  car: VehicleWithOwnership;
  from: number;
  to: number;
}

function MovementList({
  title,
  items,
}: {
  title: string;
  items: Movement[];
}) {
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="display-title mb-2 text-lg">{title}</h2>
      <div className="divide-y divide-border-base overflow-hidden rounded-2xl border border-border-base bg-surface">
        {items.map(({ car, from, to }) => (
          <Link
            key={car.vehicle.id}
            href={`/car/${car.vehicle.id}`}
            className="flex items-center justify-between gap-3 px-4 py-3 active:bg-surface-2"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {car.vehicle.model_name}
              </p>
              <p className="text-xs text-muted">
                {formatMoney(from)} → {formatMoney(to)}
              </p>
            </div>
            <ValueChange from={from} to={to} compact />
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function MarketPage() {
  const data = useVault((s) => s.data);
  const hydrated = useVault((s) => s.hydrated);
  const [timeframe, setTimeframe] = useState<TimeframeKey>("90");

  const { gainers, losers, mostValuable, recentlyValued } = useMemo(() => {
    const owned = ownedCollection(data);
    const days = TIMEFRAMES.find((t) => t.key === timeframe)?.days ?? null;
    const cutoff = days === null ? null : cutoffISO(days);

    const movements: Movement[] = [];
    for (const car of owned) {
      const history = valuationsFor(data, car.vehicle.id);
      if (history.length < 2) continue;
      const latest = history[history.length - 1];
      // Baseline: last valuation at/before the cutoff, else the earliest in range.
      let baseline = history[0];
      if (cutoff) {
        const before = history.filter((v) => v.recorded_at <= cutoff);
        baseline = before.length > 0 ? before[before.length - 1] : history[0];
      }
      if (baseline.id === latest.id || baseline.value === latest.value)
        continue;
      movements.push({ car, from: baseline.value, to: latest.value });
    }

    const pct = (m: Movement) => (m.to - m.from) / Math.abs(m.from || 1);
    return {
      gainers: movements
        .filter((m) => m.to > m.from)
        .sort((a, b) => pct(b) - pct(a))
        .slice(0, 6),
      losers: movements
        .filter((m) => m.to < m.from)
        .sort((a, b) => pct(a) - pct(b))
        .slice(0, 6),
      mostValuable: owned
        .filter((c) => c.latestValue !== null)
        .sort((a, b) => (b.latestValue ?? 0) - (a.latestValue ?? 0))
        .slice(0, 6),
      recentlyValued: owned
        .map((c) => ({
          car: c,
          last: valuationsFor(data, c.vehicle.id).at(-1),
        }))
        .filter((x) => x.last)
        .sort((a, b) =>
          (b.last?.recorded_at ?? "").localeCompare(a.last?.recorded_at ?? ""),
        )
        .slice(0, 6),
    };
  }, [data, timeframe]);

  const empty =
    gainers.length === 0 && losers.length === 0 && mostValuable.length === 0;

  return (
    <div>
      <PageHeader title="Market / Value" back />
      <div className="space-y-6 px-4 pb-8 pt-3">
        <div
          className="flex rounded-xl bg-surface p-1"
          role="group"
          aria-label="Timeframe"
        >
          {TIMEFRAMES.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={timeframe === t.key}
              onClick={() => setTimeframe(t.key)}
              className={`h-9 flex-1 rounded-lg text-xs font-semibold transition-colors ${
                timeframe === t.key
                  ? "bg-surface-3 text-foreground"
                  : "text-muted"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {hydrated && empty ? (
          <EmptyState
            icon={<ChartIcon size={28} />}
            title="No value history yet"
            message="Record estimated values on your cars and their movements will show up here."
          />
        ) : (
          <>
            <MovementList title="Biggest increases" items={gainers} />
            <MovementList title="Biggest decreases" items={losers} />

            {mostValuable.length > 0 && (
              <section>
                <h2 className="display-title mb-2 text-lg">Most valuable</h2>
                <div className="divide-y divide-border-base overflow-hidden rounded-2xl border border-border-base bg-surface">
                  {mostValuable.map((c) => (
                    <Link
                      key={c.vehicle.id}
                      href={`/car/${c.vehicle.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 active:bg-surface-2"
                    >
                      <span className="min-w-0 truncate text-sm font-medium">
                        {c.vehicle.model_name}
                      </span>
                      <span className="shrink-0 text-sm font-bold">
                        {formatMoney(c.latestValue)}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {recentlyValued.length > 0 && (
              <section>
                <h2 className="display-title mb-2 text-lg">Recently valued</h2>
                <div className="divide-y divide-border-base overflow-hidden rounded-2xl border border-border-base bg-surface">
                  {recentlyValued.map(({ car, last }) => (
                    <Link
                      key={car.vehicle.id}
                      href={`/car/${car.vehicle.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 active:bg-surface-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {car.vehicle.model_name}
                        </p>
                        <p className="text-xs text-faint">
                          {last
                            ? new Date(last.recorded_at).toLocaleDateString(
                                "en-AU",
                                { day: "numeric", month: "short" },
                              )
                            : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold">
                        {formatMoney(last?.value ?? null)}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
