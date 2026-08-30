"use client";

import { useState } from "react";
import { catalogThumb, type CatalogRelease } from "@/lib/catalog";
import { parseMoney } from "@/lib/currency";
import { useVault } from "@/lib/store/vault";
import { CatalogNameField } from "./CatalogNameField";
import { useToast } from "./ui/Toast";

/**
 * Quick Add: the fewest possible fields for logging a handful of cars fast
 * (e.g. straight after a shopping trip). Offers "Add another" after saving.
 */
export function QuickAdd() {
  const store = useVault();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [colour, setColour] = useState("");
  const [year, setYear] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [price, setPrice] = useState("");
  const [cardedOrLoose, setCardedOrLoose] = useState<"carded" | "loose">(
    "carded",
  );
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  // Catalog release picked from the autocomplete — carries the full details
  // (series, numbers, flags, reference photo) into the created car.
  const [release, setRelease] = useState<CatalogRelease | null>(null);

  function reset() {
    setRelease(null);
    setName("");
    setColour("");
    setYear("");
    setQuantity("1");
    setPrice("");
    setCardedOrLoose("carded");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const fromCatalog = release && release.name === name.trim() ? release : null;
    const vehicle = store.addVehicle({
      model_name: name.trim(),
      colour: colour.trim() || (fromCatalog?.colour ?? null),
      release_year:
        (year ? Number.parseInt(year, 10) || null : null) ??
        fromCatalog?.year ??
        null,
      manufacturer: fromCatalog?.make ?? null,
      series_name: fromCatalog?.series ?? null,
      series_number: fromCatalog?.series_number ?? null,
      mainline_number: fromCatalog?.mainline_number ?? null,
      collector_number: fromCatalog?.collector_number ?? null,
      category: fromCatalog?.category ?? null,
      is_premium: fromCatalog?.premium ?? false,
      is_mainline: fromCatalog ? !fromCatalog.premium : false,
    });
    if (fromCatalog?.image_url) {
      store.addImageFromUrl(vehicle.id, catalogThumb(fromCatalog.image_url, 1000));
    }
    const qty = Math.max(1, Number.parseInt(quantity, 10) || 1);
    for (let i = 0; i < qty; i++) {
      store.addItem(vehicle.id, {
        carded_or_loose: cardedOrLoose,
        purchase_price: price ? parseMoney(price) : null,
        purchase_date: new Date().toISOString().slice(0, 10),
      });
    }
    setLastAdded(vehicle.model_name);
    toast(`Added ${vehicle.model_name}`);
    reset();
  }

  const inputCls =
    "h-12 w-full rounded-xl border border-border-base bg-surface-2 px-3.5 text-foreground placeholder:text-faint focus:border-accent focus:outline-none";

  return (
    <form onSubmit={handleSubmit} className="space-y-4 px-4 pb-8 pt-4">
      {lastAdded && (
        <p className="rounded-xl bg-success-soft px-4 py-2.5 text-sm text-success">
          ✓ {lastAdded} added — add another?
        </p>
      )}
      <CatalogNameField
        label="Car name"
        required
        autoFocus
        value={name}
        placeholder="Toyota Supra"
        onChange={(v) => {
          setName(v);
          setRelease(null);
        }}
        onSelect={(r) => {
          setName(r.name);
          setRelease(r);
          if (r.colour && !colour.trim()) setColour(r.colour);
          if (r.year && !year.trim()) setYear(String(r.year));
        }}
        onPickCasting={() => setRelease(null)}
      />
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            Colour
          </span>
          <input
            className={inputCls}
            value={colour}
            onChange={(e) => setColour(e.target.value)}
            placeholder="Orange"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            Year
          </span>
          <input
            className={inputCls}
            value={year}
            onChange={(e) => setYear(e.target.value)}
            inputMode="numeric"
            placeholder="2025"
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            Quantity
          </span>
          <input
            className={inputCls}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            inputMode="numeric"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            Price (optional)
          </span>
          <input
            className={inputCls}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            placeholder="4.00"
          />
        </label>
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
      <button
        type="submit"
        disabled={!name.trim()}
        className="h-14 w-full rounded-2xl bg-accent display-title text-xl text-white shadow-md shadow-black/30 active:scale-[0.99] disabled:opacity-50"
      >
        Add car
      </button>
    </form>
  );
}
