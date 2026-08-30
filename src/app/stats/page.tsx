"use client";

import { useMemo } from "react";
import { BarChart } from "@/components/BarChart";
import { PageHeader } from "@/components/PageHeader";
import { StatCard } from "@/components/StatCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChartIcon } from "@/components/ui/Icons";
import { formatMoney, formatMoneyCompact } from "@/lib/currency";
import {
  activeWishlist,
  dashboardStats,
  ownedCollection,
} from "@/lib/store/selectors";
import { useVault } from "@/lib/store/vault";

function count<T>(items: T[], predicate: (item: T) => boolean): number {
  return items.filter(predicate).length;
}

function monthLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en-AU", {
    month: "short",
    year: "2-digit",
  });
}

export default function StatsPage() {
  const data = useVault((s) => s.data);
  const hydrated = useVault((s) => s.hydrated);

  const stats = useMemo(() => {
    const owned = ownedCollection(data);
    const summary = dashboardStats(data);
    const items = owned.flatMap((c) => c.items);

    // Cars acquired per month (last 12 months with activity)
    const byMonth = new Map<string, { label: string; value: number }>();
    for (const item of items) {
      const key = (item.purchase_date ?? item.created_at).slice(0, 7);
      const entry = byMonth.get(key) ?? {
        label: monthLabel(`${key}-01T00:00:00Z`),
        value: 0,
      };
      entry.value++;
      byMonth.set(key, entry);
    }
    const acquiredByMonth = [...byMonth.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 12)
      .reverse()
      .map(([, v]) => v);

    // Cars by release year
    const byYear = new Map<number, number>();
    for (const c of owned) {
      if (c.vehicle.release_year) {
        byYear.set(
          c.vehicle.release_year,
          (byYear.get(c.vehicle.release_year) ?? 0) + c.quantity,
        );
      }
    }
    const byReleaseYear = [...byYear.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([year, value]) => ({ label: String(year), value }));

    // Most collected manufacturers
    const byMfr = new Map<string, number>();
    for (const c of owned) {
      if (c.vehicle.manufacturer) {
        byMfr.set(
          c.vehicle.manufacturer,
          (byMfr.get(c.vehicle.manufacturer) ?? 0) + c.quantity,
        );
      }
    }
    const byManufacturer = [...byMfr.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({ label, value }));

    // Category breakdown
    const byCat = new Map<string, number>();
    for (const c of owned) {
      const cat = c.vehicle.category ?? "Uncategorised";
      byCat.set(cat, (byCat.get(cat) ?? 0) + c.quantity);
    }
    const byCategory = [...byCat.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({ label, value }));

    return {
      summary,
      owned,
      counts: {
        mainlines: count(owned, (c) => c.vehicle.is_mainline),
        premiums: count(owned, (c) => c.vehicle.is_premium),
        treasureHunts: count(owned, (c) => c.vehicle.is_treasure_hunt),
        superTreasureHunts: count(
          owned,
          (c) => c.vehicle.is_super_treasure_hunt,
        ),
        chases: count(owned, (c) => c.vehicle.is_chase),
        carded: items.filter((i) => i.carded_or_loose === "carded").length,
        loose: items.filter((i) => i.carded_or_loose === "loose").length,
        duplicates: count(owned, (c) => c.quantity > 1),
        wishlist: activeWishlist(data).length,
      },
      acquiredByMonth,
      byReleaseYear,
      byManufacturer,
      byCategory,
    };
  }, [data]);

  const { summary, counts } = stats;

  return (
    <div>
      <PageHeader title="Statistics" back />
      {hydrated && stats.owned.length === 0 ? (
        <EmptyState
          icon={<ChartIcon size={28} />}
          title="No statistics yet"
          message="Add some cars to your collection to see the numbers."
          actionLabel="Add car"
          actionHref="/add"
        />
      ) : (
        <div className="space-y-6 px-4 pb-8 pt-4">
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              label="Unique releases"
              value={String(summary.uniqueOwned)}
            />
            <StatCard label="Physical cars" value={String(summary.totalCars)} />
            <StatCard label="Total spent" value={formatMoney(summary.totalSpent)} />
            <StatCard
              label="Est. value"
              value={formatMoneyCompact(summary.estimatedValue)}
              accent
              sub={
                <span
                  className={summary.gain >= 0 ? "text-success" : "text-danger"}
                >
                  {summary.gain >= 0 ? "+" : "−"}
                  {formatMoney(Math.abs(summary.gain))} overall
                </span>
              }
            />
          </div>

          <section className="rounded-2xl border border-border-base bg-surface p-4">
            <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
              Breakdown
            </h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {(
                [
                  ["Mainlines", counts.mainlines],
                  ["Premiums", counts.premiums],
                  ["Treasure Hunts", counts.treasureHunts],
                  ["Super THs", counts.superTreasureHunts],
                  ["Chases", counts.chases],
                  ["Carded", counts.carded],
                  ["Loose", counts.loose],
                  ["With duplicates", counts.duplicates],
                  ["Wishlist", counts.wishlist],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between">
                  <dt className="text-muted">{label}</dt>
                  <dd className="font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {stats.acquiredByMonth.length > 1 && (
            <section className="rounded-2xl border border-border-base bg-surface p-4">
              <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
                Cars acquired by month
              </h2>
              <BarChart data={stats.acquiredByMonth} maxBars={12} />
            </section>
          )}

          {stats.byReleaseYear.length > 1 && (
            <section className="rounded-2xl border border-border-base bg-surface p-4">
              <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
                Cars by release year
              </h2>
              <BarChart data={stats.byReleaseYear} />
            </section>
          )}

          {stats.byManufacturer.length > 1 && (
            <section className="rounded-2xl border border-border-base bg-surface p-4">
              <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
                Most collected makes
              </h2>
              <BarChart data={stats.byManufacturer} />
            </section>
          )}

          {stats.byCategory.length > 1 && (
            <section className="rounded-2xl border border-border-base bg-surface p-4">
              <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
                By category
              </h2>
              <BarChart data={stats.byCategory} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
