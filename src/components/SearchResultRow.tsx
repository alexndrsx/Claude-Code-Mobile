"use client";

import Link from "next/link";
import { CarImage } from "./CarImage";
import { OwnershipPill } from "./OwnershipPill";
import { formatMoneyCompact } from "@/lib/currency";
import type { VehicleWithOwnership } from "@/lib/types";

export function SearchResultRow({ car }: { car: VehicleWithOwnership }) {
  const { vehicle: v } = car;
  return (
    <Link
      href={`/car/${v.id}`}
      className="flex gap-3 rounded-2xl border border-border-base bg-surface p-3 active:bg-surface-2"
    >
      <CarImage
        image={car.primaryImage}
        alt={v.model_name}
        className="h-16 w-16 shrink-0 rounded-xl"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 truncate font-semibold">{v.model_name}</p>
          {car.latestValue !== null && (
            <span className="shrink-0 text-sm font-semibold">
              {formatMoneyCompact(car.latestValue)}
            </span>
          )}
        </div>
        <p className="truncate text-xs text-muted">
          {[v.colour, v.release_year, v.series_name, v.collector_number && `#${v.collector_number}`]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <div className="mt-1.5">
          <OwnershipPill quantity={car.quantity} wishlisted={car.wishlisted} />
        </div>
        {car.quantity > 1 && (
          <ul className="mt-1.5 space-y-0.5">
            {car.items.map((item, i) => (
              <li key={item.id} className="text-xs text-muted">
                Copy {i + 1}: {v.colour ?? "—"} —{" "}
                <span className="capitalize">{item.carded_or_loose}</span>
                {item.storage_location ? ` · ${item.storage_location}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Link>
  );
}

