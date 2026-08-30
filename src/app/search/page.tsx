"use client";

import Link from "next/link";
import { useState } from "react";
import { OwnershipPill } from "@/components/OwnershipPill";
import { SearchResultRow } from "@/components/SearchResultRow";
import { SearchBar } from "@/components/SearchBar";
import { PlusIcon, SearchIcon, ZapIcon } from "@/components/ui/Icons";
import { useCollectionSearch } from "@/hooks/useCollectionSearch";

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const { vehicles, wishes } = useCollectionSearch(query);
  const hasQuery = query.trim().length > 0;

  return (
    <div className="px-4 pt-4">
      <div className="mb-3 flex items-center gap-2">
        <div className="flex-1">
          <SearchBar
            value={query}
            onChange={setQuery}
            autoFocus
            placeholder="Model, series, colour, year…"
          />
        </div>
        <Link
          href="/shop"
          aria-label="Shop Mode"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-accent/40 bg-accent-soft text-accent active:scale-95"
        >
          <ZapIcon size={20} />
        </Link>
      </div>

      {!hasQuery ? (
        <div className="flex flex-col items-center px-6 py-14 text-center text-muted">
          <SearchIcon size={28} className="text-faint" />
          <p className="mt-3 text-sm">
            Search across model, make, series, collector number, year, colour
            and notes.
          </p>
          <p className="mt-1 text-xs text-faint">
            Try &ldquo;skyline&rdquo;, &ldquo;gtr&rdquo; or &ldquo;82
            supra&rdquo;.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5 pb-6">
          {vehicles.map((c) => (
            <SearchResultRow key={c.vehicle.id} car={c} />
          ))}
          {wishes.map((w) => (
            <div
              key={w.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border-base bg-surface p-3"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{w.model_name}</p>
                <p className="truncate text-xs text-muted">
                  {[w.desired_variation, w.release_year, w.series_name]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <div className="mt-1.5">
                  <OwnershipPill quantity={0} wishlisted />
                </div>
              </div>
              <Link
                href={`/wishlist`}
                className="shrink-0 text-sm font-medium text-accent"
              >
                View
              </Link>
            </div>
          ))}
          {vehicles.length === 0 && wishes.length === 0 && (
            <div className="rounded-2xl border border-border-base bg-surface px-4 py-6 text-center">
              <p className="text-sm font-semibold">Not in your collection</p>
              <p className="mt-1 text-xs text-muted">
                No matches for &ldquo;{query.trim()}&rdquo;.
              </p>
            </div>
          )}
          <Link
            href={`/add?name=${encodeURIComponent(query.trim())}`}
            className="flex h-12 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border-strong text-sm font-semibold text-muted active:bg-surface"
          >
            <PlusIcon size={16} />
            Add &ldquo;{query.trim()}&rdquo; as a new car
          </Link>
        </div>
      )}
    </div>
  );
}
