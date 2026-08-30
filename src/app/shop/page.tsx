"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { CarImage } from "@/components/CarImage";
import { SearchBar } from "@/components/SearchBar";
import { BarcodeIcon, PlusIcon, XIcon, ZapIcon } from "@/components/ui/Icons";
import { useCollectionSearch } from "@/hooks/useCollectionSearch";
import { isBarcodeScanningSupported } from "@/lib/scanner";
import type { VehicleWithOwnership } from "@/lib/types";

/**
 * Shop Mode: the 2-second "do I own this?" answer while standing in a store.
 * Minimal chrome, huge search field, loud colour-coded results.
 */

function ShopResult({ car }: { car: VehicleWithOwnership }) {
  const { vehicle: v } = car;
  const owned = car.quantity > 0;
  const state = owned ? "owned" : car.wishlisted ? "wishlist" : "none";
  const frame =
    state === "owned"
      ? "border-success/50 bg-success-soft"
      : state === "wishlist"
        ? "border-warning/50 bg-warning-soft"
        : "border-border-base bg-surface";
  return (
    <Link
      href={`/car/${v.id}`}
      className={`block rounded-2xl border-2 p-4 active:scale-[0.99] ${frame}`}
    >
      <div className="flex items-center gap-3">
        <CarImage
          image={car.primaryImage}
          alt={v.model_name}
          className="h-14 w-14 shrink-0 rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold">
            {v.release_year ? `${v.release_year} ` : ""}
            {v.model_name}
          </p>
          <p className="truncate text-xs text-muted">
            {[v.colour, v.series_name].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
      <p
        className={`mt-3 text-xl font-black uppercase tracking-wide ${
          state === "owned"
            ? "text-success"
            : state === "wishlist"
              ? "text-warning"
              : "text-muted"
        }`}
      >
        {state === "owned"
          ? `Owned × ${car.quantity}`
          : state === "wishlist"
            ? "On your wishlist"
            : "Not in collection"}
      </p>
      {owned && (
        <ul className="mt-2 space-y-1">
          {car.items.map((item, i) => (
            <li key={item.id} className="text-sm text-foreground/80">
              {v.colour ?? `Copy ${i + 1}`} —{" "}
              <span className="capitalize">{item.carded_or_loose}</span>
              {item.storage_location ? ` · ${item.storage_location}` : ""}
            </li>
          ))}
        </ul>
      )}
    </Link>
  );
}

export default function ShopModePage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [scanning, setScanning] = useState(false);
  const { vehicles } = useCollectionSearch(query, 10);
  const hasQuery = query.trim().length > 0;
  const scannerAvailable = isBarcodeScanningSupported();

  return (
    <div
      className="flex min-h-dvh flex-col px-4"
      style={{ paddingTop: "calc(env(safe-area-inset-top) + 16px)" }}
    >
      <div className="mb-4 flex items-center justify-between">
        <p className="flex items-center gap-2 text-lg font-extrabold tracking-tight">
          <span className="text-accent">
            <ZapIcon size={20} />
          </span>
          Shop Mode
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          aria-label="Exit Shop Mode"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-2 text-muted"
        >
          <XIcon size={20} />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex-1">
          <SearchBar
            value={query}
            onChange={setQuery}
            autoFocus
            large
            placeholder="Search the car in your hand…"
          />
        </div>
        {scannerAvailable && (
          <button
            type="button"
            onClick={() => setScanning(true)}
            aria-label="Scan barcode"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-border-base bg-surface-2 text-muted active:scale-95"
          >
            <BarcodeIcon size={24} />
          </button>
        )}
      </div>

      <div className="mt-4 flex-1 space-y-3 pb-8">
        {!hasQuery ? (
          <p className="px-4 pt-10 text-center text-sm text-faint">
            Type a model name — you&apos;ll know in seconds whether you already
            own it.
          </p>
        ) : (
          <>
            {vehicles.map((c) => (
              <ShopResult key={c.vehicle.id} car={c} />
            ))}
            {vehicles.length === 0 && (
              <div className="rounded-2xl border-2 border-border-base bg-surface p-5 text-center">
                <p className="text-xl font-black uppercase tracking-wide text-muted">
                  Not in collection
                </p>
                <p className="mt-1 text-xs text-faint">
                  No matches for &ldquo;{query.trim()}&rdquo;
                </p>
              </div>
            )}
            <Link
              href={`/add?name=${encodeURIComponent(query.trim())}`}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-accent text-base font-bold text-white shadow-lg shadow-accent/25 active:scale-[0.99]"
            >
              <PlusIcon size={20} />
              Add to collection
            </Link>
          </>
        )}
      </div>

      {scanning && (
        <BarcodeScanner
          onDetected={(code) => {
            setScanning(false);
            setQuery(code);
          }}
          onClose={() => setScanning(false)}
        />
      )}
    </div>
  );
}
