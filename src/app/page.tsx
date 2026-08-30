"use client";

import Link from "next/link";
import { APP_NAME } from "@/lib/config";
import { formatMoney, formatMoneyCompact } from "@/lib/currency";
import { activeWishlist, dashboardStats } from "@/lib/store/selectors";
import { useVault } from "@/lib/store/vault";
import { CarImage } from "@/components/CarImage";
import { StatCard } from "@/components/StatCard";
import { ValueChange } from "@/components/ValueChange";
import { EmptyState } from "@/components/ui/EmptyState";
import { CarIcon, ChevronRightIcon, ZapIcon } from "@/components/ui/Icons";
import { DashboardSkeleton } from "@/components/ui/Skeleton";

function SectionHeader({
  title,
  href,
}: {
  title: string;
  href?: string;
}) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between">
      <h2 className="display-title text-lg">{title}</h2>
      {href && (
        <Link
          href={href}
          className="flex items-center gap-0.5 text-sm font-medium text-accent"
        >
          See all
          <ChevronRightIcon size={15} />
        </Link>
      )}
    </div>
  );
}

export default function HomePage() {
  const data = useVault((s) => s.data);
  const hydrated = useVault((s) => s.hydrated);
  const stats = dashboardStats(data);
  const wishlist = activeWishlist(data).slice(0, 4);

  return (
    <div className="px-4 pt-4">
      <div className="mb-5 flex items-center justify-between">
        <h1 className="display-title text-[1.9rem] leading-none">
          {APP_NAME.split(" ").slice(0, -1).join(" ")}{" "}
          <span className="text-accent">{APP_NAME.split(" ").at(-1)}</span>
        </h1>
        <Link
          href="/settings"
          className="text-sm font-medium text-muted"
        >
          Settings
        </Link>
      </div>

      {!hydrated ? (
        <DashboardSkeleton />
      ) : stats.totalCars === 0 && stats.wishlistCount === 0 ? (
        <>
          <ShopModeButton />
          <EmptyState
            icon={<CarIcon size={30} />}
            title="Your garage is empty"
            message="Add your first Hot Wheels to get started, or load the sample collection from Settings to look around."
            actionLabel="Add a car"
            actionHref="/add"
          />
        </>
      ) : (
        <div className="space-y-7">
          <ShopModeButton />

          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Unique cars" value={String(stats.uniqueOwned)} />
            <StatCard
              label="Total incl. dupes"
              value={String(stats.totalCars)}
            />
            <StatCard
              label="Est. value"
              value={formatMoneyCompact(stats.estimatedValue)}
              accent
              sub={
                stats.totalSpent > 0 ? (
                  <span
                    className={
                      stats.gain >= 0 ? "text-success" : "text-danger"
                    }
                  >
                    {stats.gain >= 0 ? "+" : "−"}
                    {formatMoney(Math.abs(stats.gain))} vs spent
                  </span>
                ) : undefined
              }
            />
            <StatCard label="Wishlist" value={String(stats.wishlistCount)} />
          </div>

          {stats.recentlyAdded.length > 0 && (
            <section>
              <SectionHeader title="Recently added" href="/collection" />
              <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
                {stats.recentlyAdded.map((c) => (
                  <Link
                    key={c.vehicle.id}
                    href={`/car/${c.vehicle.id}`}
                    className="w-32 shrink-0 overflow-hidden rounded-xl border border-border-base bg-surface active:scale-[0.97]"
                  >
                    <CarImage
                      image={c.primaryImage}
                      alt={c.vehicle.model_name}
                      className="aspect-square w-full"
                    />
                    <p className="truncate p-2 text-xs font-semibold">
                      {c.vehicle.model_name}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {stats.valueChanges.length > 0 && (
            <section>
              <SectionHeader title="Value changes" href="/market" />
              <div className="divide-y divide-border-base overflow-hidden rounded-2xl border border-border-base bg-surface">
                {stats.valueChanges.slice(0, 4).map((c) => (
                  <Link
                    key={c.vehicle.id}
                    href={`/car/${c.vehicle.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 active:bg-surface-2"
                  >
                    <span className="min-w-0 truncate text-sm font-medium">
                      {c.vehicle.model_name}
                    </span>
                    <ValueChange from={c.previousValue} to={c.latestValue} />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {stats.duplicates.length > 0 && (
            <section>
              <SectionHeader title="Duplicates" />
              <div className="divide-y divide-border-base overflow-hidden rounded-2xl border border-border-base bg-surface">
                {stats.duplicates.slice(0, 4).map((c) => (
                  <Link
                    key={c.vehicle.id}
                    href={`/car/${c.vehicle.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-3 active:bg-surface-2"
                  >
                    <span className="min-w-0 truncate text-sm font-medium">
                      {c.vehicle.model_name}
                    </span>
                    <span className="shrink-0 rounded-lg bg-surface-3 px-2 py-0.5 text-xs font-bold">
                      ×{c.quantity}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {wishlist.length > 0 && (
            <section className="pb-4">
              <SectionHeader title="Wishlist highlights" href="/wishlist" />
              <div className="divide-y divide-border-base overflow-hidden rounded-2xl border border-border-base bg-surface">
                {wishlist.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {w.model_name}
                      </p>
                      {w.desired_variation && (
                        <p className="truncate text-xs text-muted">
                          {w.desired_variation}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        w.priority === "grail"
                          ? "bg-accent-soft text-accent"
                          : w.priority === "high"
                            ? "bg-warning-soft text-warning"
                            : "bg-surface-3 text-muted"
                      }`}
                    >
                      {w.priority}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function ShopModeButton() {
  return (
    <Link
      href="/shop"
      className="relative mb-5 flex items-center justify-between overflow-hidden rounded-2xl border border-border-base bg-surface px-5 py-4 active:scale-[0.99]"
    >
      <div className="checker-edge" aria-hidden="true" />
      <div>
        <p className="display-title flex items-center gap-2 text-2xl text-accent">
          <ZapIcon size={19} />
          Shop Mode
        </p>
        <p className="mt-0.5 text-xs text-muted">
          In a store? Check what you own in seconds.
        </p>
      </div>
      <ChevronRightIcon size={20} className="relative text-accent" />
    </Link>
  );
}
