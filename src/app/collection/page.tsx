"use client";

import { useMemo, useState } from "react";
import { CarCard } from "@/components/CarCard";
import { CollectionFiltersSheet } from "@/components/CollectionFilters";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { CarIcon, FilterIcon } from "@/components/ui/Icons";
import { CardGridSkeleton } from "@/components/ui/Skeleton";
import {
  applyFilters,
  applySort,
  countActiveFilters,
  distinctValues,
  EMPTY_FILTERS,
  ownedCollection,
  type CollectionFilters,
  type SortKey,
} from "@/lib/store/selectors";
import { useVault } from "@/lib/store/vault";

const PAGE_SIZE = 60;

export default function CollectionPage() {
  const data = useVault((s) => s.data);
  const hydrated = useVault((s) => s.hydrated);
  const [filters, setFilters] = useState<CollectionFilters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<SortKey>("recent");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);

  const all = useMemo(() => ownedCollection(data), [data]);
  const options = useMemo(() => distinctValues(all), [all]);
  const cars = useMemo(
    () => applySort(applyFilters(all, filters), sort),
    [all, filters, sort],
  );
  const activeCount = countActiveFilters(filters);

  return (
    <div>
      <PageHeader
        title="Collection"
        action={
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className={`relative flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-medium ${
              activeCount > 0
                ? "border-accent bg-accent-soft text-accent"
                : "border-border-base bg-surface text-muted"
            }`}
          >
            <FilterIcon size={16} />
            Filter
            {activeCount > 0 && (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-white">
                {activeCount}
              </span>
            )}
          </button>
        }
      />

      <div className="px-4 pt-3">
        {!hydrated ? (
          <CardGridSkeleton />
        ) : all.length === 0 ? (
          <EmptyState
            icon={<CarIcon size={30} />}
            title="Your garage is empty"
            message="Add your first Hot Wheels to get started."
            actionLabel="Add car"
            actionHref="/add"
          />
        ) : cars.length === 0 ? (
          <EmptyState
            icon={<FilterIcon size={28} />}
            title="No cars match"
            message="Try removing some filters."
            actionLabel="Reset filters"
            onAction={() => setFilters(EMPTY_FILTERS)}
          />
        ) : (
          <>
            <p className="mb-3 text-xs text-faint">
              {cars.length} car{cars.length === 1 ? "" : "s"}
              {activeCount > 0 && " (filtered)"}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {cars.slice(0, visible).map((c) => (
                <CarCard key={c.vehicle.id} car={c} />
              ))}
            </div>
            {cars.length > visible && (
              <button
                type="button"
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
                className="mt-4 h-12 w-full rounded-xl border border-border-strong bg-surface font-medium"
              >
                Show more ({cars.length - visible} remaining)
              </button>
            )}
          </>
        )}
      </div>

      <CollectionFiltersSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        filters={filters}
        onChange={setFilters}
        sort={sort}
        onSortChange={setSort}
        options={options}
      />
    </div>
  );
}
