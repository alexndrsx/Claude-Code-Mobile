"use client";

import Link from "next/link";
import { formatMoneyCompact } from "@/lib/currency";
import type { VehicleWithOwnership } from "@/lib/types";
import { CarBadges } from "./CarBadge";
import { CarImage } from "./CarImage";

/** Collection grid card — image-forward, with the key facts at a glance. */
export function CarCard({ car }: { car: VehicleWithOwnership }) {
  const { vehicle: v, quantity, primaryImage, latestValue } = car;
  return (
    <Link
      href={`/car/${v.id}`}
      className="group overflow-hidden rounded-2xl border border-border-base bg-surface transition-transform active:scale-[0.98]"
    >
      <div className="relative">
        <CarImage
          image={primaryImage}
          alt={v.model_name}
          className="aspect-[4/3] w-full"
          sizesHint="(max-width: 512px) 50vw, 250px"
        />
        {quantity > 1 && (
          <span className="display-figure absolute right-2 top-2 rounded-md bg-black/70 px-2 py-0.5 text-[13px] text-white backdrop-blur">
            ×{quantity}
          </span>
        )}
        <div className="absolute bottom-2 left-2">
          <CarBadges vehicle={v} small limit={2} />
        </div>
      </div>
      <div className="p-3">
        <h3 className="truncate text-sm font-semibold leading-tight">
          {v.model_name}
        </h3>
        <p className="mt-0.5 truncate text-xs text-muted">
          {[v.colour, v.release_year, v.series_name]
            .filter(Boolean)
            .join(" · ") || "—"}
        </p>
        <div className="mt-1.5 flex items-center justify-between text-xs">
          <span className="text-faint">
            {v.collector_number ? `#${v.collector_number}` : ""}
          </span>
          {latestValue !== null && (
            <span className="display-figure text-[15px] text-foreground">
              {formatMoneyCompact(latestValue)}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
