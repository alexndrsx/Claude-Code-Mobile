"use client";

import {
  countActiveFilters,
  EMPTY_FILTERS,
  SORT_LABELS,
  type CollectionFilters as Filters,
  type SortKey,
} from "@/lib/store/selectors";
import { Sheet } from "./ui/Sheet";

/** Bottom-sheet with the full filter + sort controls for the collection. */

function SelectRow<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | null;
  options: T[];
  onChange: (v: T | null) => void;
}) {
  if (options.length === 0) return null;
  return (
    <label className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm text-muted">{label}</span>
      <select
        value={value === null ? "" : String(value)}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === "") return onChange(null);
          onChange(
            (typeof options[0] === "number"
              ? Number(raw)
              : raw) as T,
          );
        }}
        className="h-11 max-w-[55%] flex-1 truncate rounded-xl border border-border-base bg-surface-2 px-3 text-sm"
      >
        <option value="">Any</option>
        {options.map((o) => (
          <option key={String(o)} value={String(o)}>
            {String(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

function FlagChip({
  label,
  active,
  onToggle,
}: {
  label: string;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      className={`h-10 rounded-xl border px-3.5 text-sm font-medium transition-colors ${
        active
          ? "border-accent bg-accent-soft text-accent"
          : "border-border-base bg-surface-2 text-muted"
      }`}
    >
      {label}
    </button>
  );
}

export function CollectionFiltersSheet({
  open,
  onClose,
  filters,
  onChange,
  sort,
  onSortChange,
  options,
}: {
  open: boolean;
  onClose: () => void;
  filters: Filters;
  onChange: (f: Filters) => void;
  sort: SortKey;
  onSortChange: (s: SortKey) => void;
  options: {
    years: number[];
    series: string[];
    manufacturers: string[];
    colours: string[];
    categories: string[];
    purchaseYears: number[];
    storageLocations: string[];
  };
}) {
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) =>
    onChange({ ...filters, [key]: value });
  const activeCount = countActiveFilters(filters);

  return (
    <Sheet open={open} onClose={onClose} title="Filter & sort">
      <div className="space-y-5 pb-4">
        <section>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-faint">
            Sort by
          </h3>
          <select
            value={sort}
            onChange={(e) => onSortChange(e.target.value as SortKey)}
            aria-label="Sort collection"
            className="h-12 w-full rounded-xl border border-border-base bg-surface-2 px-3 text-sm"
          >
            {Object.entries(SORT_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </section>

        <section>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-faint">
            Details
          </h3>
          <SelectRow
            label="Year"
            value={filters.year}
            options={options.years}
            onChange={(v) => set("year", v)}
          />
          <SelectRow
            label="Series"
            value={filters.series}
            options={options.series}
            onChange={(v) => set("series", v)}
          />
          <SelectRow
            label="Make"
            value={filters.manufacturer}
            options={options.manufacturers}
            onChange={(v) => set("manufacturer", v)}
          />
          <SelectRow
            label="Colour"
            value={filters.colour}
            options={options.colours}
            onChange={(v) => set("colour", v)}
          />
          <SelectRow
            label="Category"
            value={filters.category}
            options={options.categories}
            onChange={(v) => set("category", v)}
          />
          <SelectRow
            label="Purchase year"
            value={filters.purchaseYear}
            options={options.purchaseYears}
            onChange={(v) => set("purchaseYear", v)}
          />
          <SelectRow
            label="Storage"
            value={filters.storageLocation}
            options={options.storageLocations}
            onChange={(v) => set("storageLocation", v)}
          />
        </section>

        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">
            Type
          </h3>
          <div className="flex flex-wrap gap-2">
            <FlagChip
              label="Carded"
              active={filters.carded}
              onToggle={() => set("carded", !filters.carded)}
            />
            <FlagChip
              label="Loose"
              active={filters.loose}
              onToggle={() => set("loose", !filters.loose)}
            />
            <FlagChip
              label="Mainline"
              active={filters.mainline}
              onToggle={() => set("mainline", !filters.mainline)}
            />
            <FlagChip
              label="Premium"
              active={filters.premium}
              onToggle={() => set("premium", !filters.premium)}
            />
            <FlagChip
              label="Treasure Hunt"
              active={filters.treasureHunt}
              onToggle={() => set("treasureHunt", !filters.treasureHunt)}
            />
            <FlagChip
              label="Super TH"
              active={filters.superTreasureHunt}
              onToggle={() =>
                set("superTreasureHunt", !filters.superTreasureHunt)
              }
            />
            <FlagChip
              label="Chase"
              active={filters.chase}
              onToggle={() => set("chase", !filters.chase)}
            />
            <FlagChip
              label="Zamac"
              active={filters.zamac}
              onToggle={() => set("zamac", !filters.zamac)}
            />
            <FlagChip
              label="RLC"
              active={filters.rlc}
              onToggle={() => set("rlc", !filters.rlc)}
            />
            <FlagChip
              label="Error"
              active={filters.error}
              onToggle={() => set("error", !filters.error)}
            />
            <FlagChip
              label="Custom"
              active={filters.custom}
              onToggle={() => set("custom", !filters.custom)}
            />
            <FlagChip
              label="Duplicates"
              active={filters.duplicatesOnly}
              onToggle={() => set("duplicatesOnly", !filters.duplicatesOnly)}
            />
          </div>
        </section>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={() => onChange(EMPTY_FILTERS)}
            disabled={activeCount === 0}
            className="h-12 flex-1 rounded-xl border border-border-strong bg-surface font-medium disabled:opacity-40"
          >
            Reset filters
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-12 flex-1 rounded-xl bg-accent font-semibold text-white"
          >
            Done
          </button>
        </div>
      </div>
    </Sheet>
  );
}
