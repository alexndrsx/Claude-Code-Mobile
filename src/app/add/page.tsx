"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CarForm } from "@/components/CarForm";
import { CarImage } from "@/components/CarImage";
import { PageHeader } from "@/components/PageHeader";
import { QuickAdd } from "@/components/QuickAdd";
import { useToast } from "@/components/ui/Toast";
import { parseMoney } from "@/lib/currency";
import { ownershipFor } from "@/lib/store/selectors";
import { useVault } from "@/lib/store/vault";
import type { Vehicle } from "@/lib/types";

/**
 * Add flow. Three shapes depending on how you arrive:
 *  - /add                → full form (with a Quick Add tab)
 *  - /add?vehicle=<id>   → add another copy of an existing release
 *  - /add?name=…         → full form prefilled (from search / Shop Mode)
 *  - /add?wishlist=<id>  → full form prefilled from a wishlist entry
 */

function AddCopyFlow({ vehicle }: { vehicle: Vehicle }) {
  const router = useRouter();
  const { toast } = useToast();
  const store = useVault();
  const data = useVault((s) => s.data);
  const own = ownershipFor(data, vehicle);

  const [cardedOrLoose, setCardedOrLoose] = useState<"carded" | "loose">(
    "carded",
  );
  const [price, setPrice] = useState("");
  const [where, setWhere] = useState("");
  const [storage, setStorage] = useState("");

  function save() {
    store.addItem(vehicle.id, {
      carded_or_loose: cardedOrLoose,
      purchase_price: price ? parseMoney(price) : null,
      purchase_location: where.trim() || null,
      storage_location: storage.trim() || null,
      purchase_date: new Date().toISOString().slice(0, 10),
    });
    toast(`Copy added — you now own ${own.quantity + 1}`);
    router.replace(`/car/${vehicle.id}`);
  }

  const inputCls =
    "h-12 w-full rounded-xl border border-border-base bg-surface-2 px-3.5 placeholder:text-faint focus:border-accent focus:outline-none";

  return (
    <div className="space-y-4 px-4 pb-8 pt-4">
      <div className="flex items-center gap-3 rounded-2xl border border-border-base bg-surface p-3">
        <CarImage
          image={own.primaryImage}
          alt={vehicle.model_name}
          className="h-16 w-16 shrink-0 rounded-xl"
        />
        <div className="min-w-0">
          <p className="truncate font-semibold">{vehicle.model_name}</p>
          <p className="text-xs text-muted">
            {[vehicle.colour, vehicle.release_year, vehicle.series_name]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-1 text-xs font-semibold text-success">
            You already own {own.quantity}
          </p>
        </div>
      </div>

      <div className="flex gap-2" role="group" aria-label="Carded or loose">
        {(["carded", "loose"] as const).map((opt) => (
          <button
            key={opt}
            type="button"
            aria-pressed={cardedOrLoose === opt}
            onClick={() => setCardedOrLoose(opt)}
            className={`h-12 flex-1 rounded-xl border text-sm font-bold uppercase tracking-wide ${
              cardedOrLoose === opt
                ? "border-accent bg-accent-soft text-accent"
                : "border-border-base bg-surface-2 text-muted"
            }`}
          >
            {opt}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            Price (AUD)
          </span>
          <input
            className={inputCls}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            placeholder="4.00"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            Store
          </span>
          <input
            className={inputCls}
            value={where}
            onChange={(e) => setWhere(e.target.value)}
            placeholder="Kmart"
          />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-muted">
          Storage location
        </span>
        <input
          className={inputCls}
          list="storage-locations-copy"
          value={storage}
          onChange={(e) => setStorage(e.target.value)}
          placeholder="Box A"
        />
        <datalist id="storage-locations-copy">
          {data.storage_locations.map((l) => (
            <option key={l.id} value={l.name} />
          ))}
        </datalist>
      </label>
      <button
        type="button"
        onClick={save}
        className="h-14 w-full rounded-2xl bg-accent display-title text-xl text-white shadow-md shadow-black/30 active:scale-[0.99]"
      >
        Add to collection
      </button>
    </div>
  );
}

function AddPageInner() {
  const params = useSearchParams();
  const data = useVault((s) => s.data);
  const [tab, setTab] = useState<"full" | "quick">("full");

  const vehicleId = params.get("vehicle");
  const wishlistId = params.get("wishlist");
  const initialName = params.get("name") ?? undefined;

  const copyVehicle = vehicleId
    ? data.vehicles.find((v) => v.id === vehicleId && !v.deleted_at)
    : undefined;
  const wish = wishlistId
    ? data.wishlist_items.find((w) => w.id === wishlistId)
    : undefined;

  if (copyVehicle) {
    return (
      <div>
        <PageHeader title="Add another copy" back />
        <AddCopyFlow vehicle={copyVehicle} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Add car" />
      <div className="px-4 pt-3">
        <div
          className="flex rounded-xl bg-surface p-1"
          role="tablist"
          aria-label="Add mode"
        >
          {(
            [
              ["full", "Full details"],
              ["quick", "Quick add"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`h-10 flex-1 rounded-lg text-sm font-semibold transition-colors ${
                tab === key ? "bg-surface-3 text-foreground" : "text-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {tab === "full" ? (
        <CarForm
          initialName={initialName ?? wish?.model_name}
          wishlistId={wish?.id}
        />
      ) : (
        <QuickAdd />
      )}
    </div>
  );
}

export default function AddPage() {
  return (
    <Suspense fallback={null}>
      <AddPageInner />
    </Suspense>
  );
}
