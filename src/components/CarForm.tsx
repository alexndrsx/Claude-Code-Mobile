"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  groupCatalogMatches,
  releaseToIdentified,
  searchCatalog,
  type CatalogGroup,
  type CatalogRelease,
} from "@/lib/catalog";
import { parseMoney } from "@/lib/currency";
import {
  identifyCardPhoto,
  identifyEnabled,
  type IdentifiedCard,
} from "@/lib/identify";
import { ocrBundleAvailable } from "@/lib/ocr";
import { buildDoc, searchDocs, vehicleSearchText } from "@/lib/search";
import { liveVehicles, ownershipFor } from "@/lib/store/selectors";
import { useVault } from "@/lib/store/vault";
import {
  FLAG_LABELS,
  SPECIAL_FLAGS,
  type SpecialFlag,
  type Vehicle,
} from "@/lib/types";
import { OwnershipPill } from "./OwnershipPill";
import {
  CameraIcon,
  CarIcon,
  ChevronDownIcon,
  SearchIcon,
  SparkleIcon,
  UploadIcon,
  XIcon,
} from "./ui/Icons";
import { useToast } from "./ui/Toast";

interface FormState {
  model_name: string;
  manufacturer: string;
  casting_name: string;
  release_year: string;
  series_name: string;
  collector_number: string;
  series_number: string;
  mainline_number: string;
  colour: string;
  wheel_type: string;
  base_variation: string;
  country: string;
  category: string;
  notes: string;
  flags: Record<SpecialFlag, boolean>;
  // copy details (create mode)
  quantity: string;
  carded_or_loose: "carded" | "loose";
  card_condition: string;
  purchase_price: string;
  purchase_date: string;
  purchase_location: string;
  storage_location: string;
  estimated_value: string;
}

function emptyForm(): FormState {
  return {
    model_name: "",
    manufacturer: "",
    casting_name: "",
    release_year: "",
    series_name: "",
    collector_number: "",
    series_number: "",
    mainline_number: "",
    colour: "",
    wheel_type: "",
    base_variation: "",
    country: "",
    category: "",
    notes: "",
    flags: Object.fromEntries(
      SPECIAL_FLAGS.map((f) => [f, false]),
    ) as Record<SpecialFlag, boolean>,
    quantity: "1",
    carded_or_loose: "carded",
    card_condition: "",
    purchase_price: "",
    purchase_date: "",
    purchase_location: "",
    storage_location: "",
    estimated_value: "",
  };
}

function formFromVehicle(v: Vehicle): FormState {
  return {
    ...emptyForm(),
    model_name: v.model_name,
    manufacturer: v.manufacturer ?? "",
    casting_name: v.casting_name ?? "",
    release_year: v.release_year?.toString() ?? "",
    series_name: v.series_name ?? "",
    collector_number: v.collector_number ?? "",
    series_number: v.series_number ?? "",
    mainline_number: v.mainline_number ?? "",
    colour: v.colour ?? "",
    wheel_type: v.wheel_type ?? "",
    base_variation: v.base_variation ?? "",
    country: v.country ?? "",
    category: v.category ?? "",
    notes: v.notes ?? "",
    flags: Object.fromEntries(
      SPECIAL_FLAGS.map((f) => [f, v[f]]),
    ) as Record<SpecialFlag, boolean>,
  };
}

const nul = (s: string) => (s.trim() ? s.trim() : null);

function TextField({
  label,
  value,
  onChange,
  placeholder,
  inputMode,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  inputMode?: "text" | "numeric" | "decimal";
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted">
        {label}
        {required && <span className="text-accent"> *</span>}
      </span>
      <input
        type="text"
        inputMode={inputMode}
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-12 w-full rounded-xl border border-border-base bg-surface-2 px-3.5 text-foreground placeholder:text-faint focus:border-accent focus:outline-none"
      />
    </label>
  );
}

export function CarForm({
  vehicle,
  initialName,
  wishlistId,
  onDone,
}: {
  /** When set, edit this vehicle's release details. */
  vehicle?: Vehicle;
  /** Prefill for the model name (e.g. arriving from search/Shop Mode). */
  initialName?: string;
  /** When arriving via "Mark as acquired" with extra details. */
  wishlistId?: string;
  onDone?: (vehicleId: string) => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const store = useVault();
  const isEdit = Boolean(vehicle);

  const [form, setForm] = useState<FormState>(() =>
    vehicle
      ? formFromVehicle(vehicle)
      : { ...emptyForm(), model_name: initialName ?? "" },
  );
  const [showDetails, setShowDetails] = useState(isEdit);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [dismissedMatch, setDismissedMatch] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [identifying, setIdentifying] = useState(false);
  const [scanning, setScanning] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const libraryInputRef = useRef<HTMLInputElement>(null);
  // The single-file preview build can't serve the OCR assets or API routes.
  // In the app, OCR assets are served from /ocr; the single-file preview
  // instead embeds the whole engine — see lib/ocr.ts.
  const scanAvailable =
    !process.env.NEXT_PUBLIC_PREVIEW_BUILD || ocrBundleAvailable();

  useEffect(() => {
    if (!isEdit) void identifyEnabled().then(setAiEnabled);
  }, [isEdit]);

  // Catalog autocomplete on the model name: "nissan s" → Skylines, Silvias…
  // One row per casting; a single-release row fills everything, a
  // multi-release casting fills the name and drills into its releases.
  const [catalogGroups, setCatalogGroups] = useState<CatalogGroup[]>([]);
  const [nameFocused, setNameFocused] = useState(false);
  const [appliedName, setAppliedName] = useState<string | null>(null);
  // Reference photo from an applied catalog release (used if no own photo).
  const [catalogImageUrl, setCatalogImageUrl] = useState<string | null>(null);

  useEffect(() => {
    if (isEdit) return;
    const name = form.model_name.trim();
    if (name.length < 3) {
      setCatalogGroups([]);
      return;
    }
    const timer = setTimeout(() => {
      void searchCatalog(name).then((matches) =>
        setCatalogGroups(groupCatalogMatches(matches)),
      );
    }, 200);
    return () => clearTimeout(timer);
  }, [form.model_name, isEdit]);

  const dropdownOpen =
    !isEdit &&
    nameFocused &&
    catalogGroups.length > 0 &&
    form.model_name.trim() !== appliedName;

  function applyCatalog(r: CatalogRelease) {
    const id = releaseToIdentified(r);
    setForm((f) => ({
      ...f,
      model_name: id.model_name ?? f.model_name,
      manufacturer: id.manufacturer ?? f.manufacturer,
      release_year: id.release_year?.toString() ?? f.release_year,
      series_name: id.series_name ?? f.series_name,
      collector_number: id.collector_number ?? f.collector_number,
      series_number: id.series_number ?? f.series_number,
      mainline_number: id.mainline_number ?? f.mainline_number,
      colour: id.colour ?? f.colour,
      category: id.category ?? f.category,
      flags: { ...f.flags, ...id.flags },
    }));
    if (id.series_name || id.series_number) setShowDetails(true);
    if (r.image_url && !photo) setCatalogImageUrl(r.image_url);
    setAppliedName(r.name);
    toast(`Filled from catalog: ${r.name}`);
  }

  function selectCatalogGroup(g: CatalogGroup) {
    if (g.release) {
      applyCatalog(g.release);
    } else {
      // Drill down: fill the name; the dropdown re-queries and now lists
      // this casting's individual releases.
      setForm((f) => ({
        ...f,
        model_name: g.name,
        manufacturer: f.manufacturer.trim() ? f.manufacturer : (g.sample.make ?? ""),
        category: f.category.trim() ? f.category : (g.sample.category ?? ""),
      }));
    }
  }

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  // Duplicate detection: as the name is typed, look for likely matches.
  const data = useVault((s) => s.data);
  const possibleMatch = useMemo(() => {
    if (isEdit || dismissedMatch) return null;
    const name = form.model_name.trim();
    if (name.length < 4) return null;
    const docs = liveVehicles(data).map((v) =>
      buildDoc(v, vehicleSearchText(v)),
    );
    const hit = searchDocs(docs, name, 1)[0];
    return hit ? ownershipFor(data, hit) : null;
  }, [form.model_name, data, isEdit, dismissedMatch]);

  function handlePhoto(file: File | null) {
    setPhoto(file);
    if (file) setCatalogImageUrl(null);
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoPreview(file ? URL.createObjectURL(file) : null);
    // Scan automatically so a photo prefills details without an extra tap.
    if (file && !isEdit && scanAvailable) void runScan(file);
  }

  /** Prefill from AI identification — never overwrite what's already typed. */
  function applyIdentified(r: IdentifiedCard) {
    setForm((f) => {
      const fill = (current: string, value: string | null) =>
        current.trim() ? current : (value ?? "");
      return {
        ...f,
        model_name: fill(f.model_name, r.model_name),
        manufacturer: fill(f.manufacturer, r.manufacturer),
        release_year: fill(f.release_year, r.release_year?.toString() ?? null),
        series_name: fill(f.series_name, r.series_name),
        collector_number: fill(f.collector_number, r.collector_number),
        series_number: fill(f.series_number, r.series_number),
        mainline_number: fill(f.mainline_number, r.mainline_number),
        colour: fill(f.colour, r.colour),
        category: fill(f.category, r.category),
        flags: { ...f.flags, ...r.flags },
      };
    });
    if (
      r.series_name ||
      r.collector_number ||
      r.mainline_number ||
      r.series_number
    ) {
      setShowDetails(true);
    }
  }

  /** Free on-device path: OCR the card text, parse it with rules. */
  async function runScan(file: File | Blob) {
    if (scanning) return;
    setScanning(true);
    try {
      const { scanCardPhoto } = await import("@/lib/cardscan");
      const result = await scanCardPhoto(file);
      if (!result.model_name && !result.series_name && !result.mainline_number) {
        toast(
          aiEnabled
            ? "Couldn't read the card — try AI identify or a straighter photo"
            : "Couldn't read the card — try a straighter, closer photo",
          "info",
        );
      } else {
        applyIdentified(result);
        toast(
          result.model_name
            ? `Read: ${result.model_name}`
            : "Read some details — check them over",
        );
      }
    } catch {
      toast(
        process.env.NEXT_PUBLIC_PREVIEW_BUILD
          ? "This sandbox blocked the reader — scanning works in the installed app"
          : "Card scanning couldn't start on this device",
        "error",
      );
    } finally {
      setScanning(false);
    }
  }

  async function handleIdentify() {
    if (!photo || identifying) return;
    setIdentifying(true);
    try {
      const result = await identifyCardPhoto(photo);
      if (!result.model_name) {
        toast("Couldn't read a model name — check the details", "info");
      } else if (result.confidence === "low") {
        toast("Card read with low confidence — please double-check", "info");
      } else {
        toast(`Identified: ${result.model_name}`);
      }
      applyIdentified(result);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Identification failed", "error");
    } finally {
      setIdentifying(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.model_name.trim() || saving) return;
    setSaving(true);
    try {
      const fields = {
        model_name: form.model_name.trim(),
        manufacturer: nul(form.manufacturer),
        casting_name: nul(form.casting_name),
        release_year: form.release_year
          ? Number.parseInt(form.release_year, 10) || null
          : null,
        series_name: nul(form.series_name),
        collector_number: nul(form.collector_number),
        series_number: nul(form.series_number),
        mainline_number: nul(form.mainline_number),
        colour: nul(form.colour),
        wheel_type: nul(form.wheel_type),
        base_variation: nul(form.base_variation),
        country: nul(form.country),
        category: nul(form.category),
        notes: nul(form.notes),
        ...form.flags,
      };

      let vehicleId: string;
      if (isEdit && vehicle) {
        store.updateVehicle(vehicle.id, fields);
        vehicleId = vehicle.id;
        toast("Car updated");
      } else {
        const created = store.addVehicle(fields);
        vehicleId = created.id;
        const qty = Math.max(1, Number.parseInt(form.quantity, 10) || 1);
        for (let i = 0; i < qty; i++) {
          store.addItem(created.id, {
            carded_or_loose: form.carded_or_loose,
            card_condition: nul(form.card_condition),
            purchase_price: form.purchase_price
              ? parseMoney(form.purchase_price)
              : null,
            purchase_date: nul(form.purchase_date),
            purchase_location: nul(form.purchase_location),
            storage_location: nul(form.storage_location),
          });
        }
        const estimated = form.estimated_value
          ? parseMoney(form.estimated_value)
          : null;
        if (estimated !== null) store.setValuation(created.id, estimated);
        if (wishlistId) {
          store.updateWishlistItem(wishlistId, {
            acquired_at: new Date().toISOString(),
            vehicle_id: created.id,
          });
        }
        toast("Added to collection");
      }
      if (photo) await store.addImage(vehicleId, photo);
      else if (!isEdit && catalogImageUrl) {
        store.addImageFromUrl(vehicleId, catalogImageUrl);
      }
      if (onDone) onDone(vehicleId);
      else router.replace(`/car/${vehicleId}`);
    } finally {
      setSaving(false);
    }
  }

  const storageOptions = data.storage_locations.map((l) => l.name);

  return (
    <form onSubmit={handleSubmit} className="space-y-5 px-4 pb-8 pt-4">
      {/* Photo. Two inputs: `capture` opens the camera directly, the plain
          one opens the photo library / file picker. */}
      <div>
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => handlePhoto(e.target.files?.[0] ?? null)}
        />
        <input
          ref={libraryInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => handlePhoto(e.target.files?.[0] ?? null)}
        />
        {photoPreview ? (
          <div className="space-y-2">
            <div className="relative overflow-hidden rounded-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
              <img
                src={photoPreview}
                alt="Selected photo"
                className="aspect-[4/3] w-full object-cover"
              />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => handlePhoto(null)}
                className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white"
              >
                <XIcon size={18} />
              </button>
            </div>
            {!isEdit &&
              (scanAvailable || aiEnabled ? (
                <div className="flex gap-2">
                  {scanAvailable && (
                    <button
                      type="button"
                      onClick={() => photo && void runScan(photo)}
                      disabled={scanning || identifying}
                      className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface-2 text-sm font-semibold disabled:opacity-60"
                    >
                      <span className={scanning ? "animate-pulse-soft" : ""}>
                        <SearchIcon size={16} />
                      </span>
                      {scanning ? "Reading card…" : "Re-scan card (free)"}
                    </button>
                  )}
                  {aiEnabled && (
                    <button
                      type="button"
                      onClick={handleIdentify}
                      disabled={identifying || scanning}
                      className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent-soft text-sm font-semibold text-accent disabled:opacity-60"
                    >
                      <span className={identifying ? "animate-pulse-soft" : ""}>
                        <SparkleIcon size={17} />
                      </span>
                      {identifying ? "Identifying…" : "AI identify"}
                    </button>
                  )}
                </div>
              ) : (
                <p className="rounded-xl bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-faint">
                  Card scanning (auto-reads the name, series and numbers off
                  the card) runs in the installed app — this preview can&apos;t
                  carry the on-device reader.
                </p>
              ))}
          </div>
        ) : catalogImageUrl && !isEdit ? (
          <div className="space-y-2">
            <div className="relative overflow-hidden rounded-2xl bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element -- external catalog reference photo */}
              <img
                src={catalogImageUrl}
                alt="Catalog reference photo"
                className="aspect-[4/3] w-full object-contain"
                onError={() => setCatalogImageUrl(null)}
              />
              <button
                type="button"
                aria-label="Remove reference photo"
                onClick={() => setCatalogImageUrl(null)}
                className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white"
              >
                <XIcon size={18} />
              </button>
            </div>
            <p className="text-xs text-faint">
              Reference photo from the release catalog — take or upload your
              own to replace it.
            </p>
          </div>
        ) : (
          !isEdit && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex h-24 flex-1 flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border-strong bg-surface text-muted active:bg-surface-2"
              >
                <CameraIcon size={24} />
                <span className="text-sm font-medium">Take photo</span>
              </button>
              <button
                type="button"
                onClick={() => libraryInputRef.current?.click()}
                className="flex h-24 flex-1 flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border-strong bg-surface text-muted active:bg-surface-2"
              >
                <UploadIcon size={24} />
                <span className="text-sm font-medium">Upload photo</span>
              </button>
            </div>
          )
        )}
      </div>

      {/* Model name with catalog autocomplete */}
      <div className="relative">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">
            Model name <span className="text-accent">*</span>
          </span>
          <input
            type="text"
            value={form.model_name}
            required
            role="combobox"
            aria-expanded={dropdownOpen}
            aria-autocomplete="list"
            onChange={(e) => {
              set("model_name", e.target.value);
              setDismissedMatch(false);
              setAppliedName(null);
            }}
            onFocus={() => setNameFocused(true)}
            onBlur={() => setTimeout(() => setNameFocused(false), 150)}
            placeholder="e.g. Nissan Skyline GT-R (R34)"
            className="h-12 w-full rounded-xl border border-border-base bg-surface-2 px-3.5 text-foreground placeholder:text-faint focus:border-accent focus:outline-none"
          />
        </label>
        {dropdownOpen && (
          <ul
            role="listbox"
            aria-label="Catalog suggestions"
            className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border-strong bg-surface-2 shadow-xl shadow-black/40"
          >
            {catalogGroups.map((g) => (
              <li key={`${g.name}-${g.release?.year ?? "all"}`}>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    selectCatalogGroup(g);
                  }}
                  className="flex w-full items-center gap-3 border-b border-border-base px-3 py-2.5 text-left last:border-b-0 active:bg-surface-3"
                >
                  {g.sample.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- external catalog thumbnail
                    <img
                      src={g.sample.image_url}
                      alt=""
                      loading="lazy"
                      className="h-10 w-10 shrink-0 rounded-lg bg-surface-3 object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.visibility =
                          "hidden";
                      }}
                    />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-faint">
                      <CarIcon size={20} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {g.name}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {g.release
                        ? [
                            g.release.year,
                            g.release.series &&
                              `${g.release.series}${g.release.series_number ? ` ${g.release.series_number}` : ""}`,
                            g.release.colour,
                          ]
                            .filter(Boolean)
                            .join(" · ") ||
                          [g.release.make, g.release.category]
                            .filter(Boolean)
                            .join(" · ")
                        : [
                            `${g.count} releases`,
                            g.sample.make ?? g.sample.category,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                    </span>
                  </span>
                  {g.release && (
                    <span className="shrink-0 rounded-lg bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                      Fill
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {possibleMatch && (
        <div className="rounded-2xl border border-warning/40 bg-warning-soft p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-warning">
            Possible match
          </p>
          <div className="mt-2 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">
                {possibleMatch.vehicle.release_year
                  ? `${possibleMatch.vehicle.release_year} `
                  : ""}
                {possibleMatch.vehicle.model_name}
                {possibleMatch.vehicle.colour
                  ? ` — ${possibleMatch.vehicle.colour}`
                  : ""}
              </p>
              <div className="mt-1">
                <OwnershipPill
                  quantity={possibleMatch.quantity}
                  wishlisted={possibleMatch.wishlisted}
                />
              </div>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() =>
                router.push(`/add?vehicle=${possibleMatch.vehicle.id}`)
              }
              className="h-11 flex-1 rounded-xl bg-accent px-3 text-sm font-semibold text-white"
            >
              Add another copy
            </button>
            <button
              type="button"
              onClick={() => setDismissedMatch(true)}
              className="h-11 flex-1 rounded-xl border border-border-strong bg-surface px-3 text-sm font-medium"
            >
              Different variation
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Colour"
          value={form.colour}
          onChange={(v) => set("colour", v)}
          placeholder="Blue"
        />
        <TextField
          label="HW year"
          value={form.release_year}
          onChange={(v) => set("release_year", v)}
          placeholder="2025"
          inputMode="numeric"
        />
      </div>

      {/* Special flags */}
      <div>
        <span className="mb-1.5 block text-xs font-medium text-muted">
          Special edition
        </span>
        <div className="flex flex-wrap gap-2">
          {SPECIAL_FLAGS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={form.flags[f]}
              onClick={() =>
                set("flags", { ...form.flags, [f]: !form.flags[f] })
              }
              className={`h-10 rounded-xl border px-3 text-sm font-medium transition-colors ${
                form.flags[f]
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-border-base bg-surface-2 text-muted"
              }`}
            >
              {FLAG_LABELS[f]}
            </button>
          ))}
        </div>
      </div>

      {/* Collapsible extra details */}
      <button
        type="button"
        onClick={() => setShowDetails((s) => !s)}
        aria-expanded={showDetails}
        className="flex w-full items-center justify-between rounded-xl bg-surface px-4 py-3 text-sm font-semibold"
      >
        More details
        <span
          className={`text-faint transition-transform ${showDetails ? "rotate-180" : ""}`}
        >
          <ChevronDownIcon size={18} />
        </span>
      </button>

      {showDetails && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Make"
              value={form.manufacturer}
              onChange={(v) => set("manufacturer", v)}
              placeholder="Nissan"
            />
            <TextField
              label="Casting"
              value={form.casting_name}
              onChange={(v) => set("casting_name", v)}
            />
          </div>
          <TextField
            label="Series"
            value={form.series_name}
            onChange={(v) => set("series_name", v)}
            placeholder="HW Turbo"
          />
          <div className="grid grid-cols-3 gap-3">
            <TextField
              label="Collector #"
              value={form.collector_number}
              onChange={(v) => set("collector_number", v)}
              placeholder="084"
            />
            <TextField
              label="Series #"
              value={form.series_number}
              onChange={(v) => set("series_number", v)}
              placeholder="4/10"
            />
            <TextField
              label="Mainline #"
              value={form.mainline_number}
              onChange={(v) => set("mainline_number", v)}
              placeholder="84/250"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Wheels"
              value={form.wheel_type}
              onChange={(v) => set("wheel_type", v)}
            />
            <TextField
              label="Base"
              value={form.base_variation}
              onChange={(v) => set("base_variation", v)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Country"
              value={form.country}
              onChange={(v) => set("country", v)}
              placeholder="Malaysia"
            />
            <TextField
              label="Category"
              value={form.category}
              onChange={(v) => set("category", v)}
              placeholder="JDM"
            />
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">
              Notes
            </span>
            <textarea
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-border-base bg-surface-2 px-3.5 py-2.5 text-foreground placeholder:text-faint focus:border-accent focus:outline-none"
            />
          </label>
        </div>
      )}

      {/* My copy — create mode only */}
      {!isEdit && (
        <div className="space-y-3 rounded-2xl border border-border-base bg-surface p-4">
          <h3 className="text-sm font-semibold">My copy</h3>
          <div className="flex gap-2" role="group" aria-label="Carded or loose">
            {(["carded", "loose"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                aria-pressed={form.carded_or_loose === opt}
                onClick={() => set("carded_or_loose", opt)}
                className={`h-12 flex-1 rounded-xl border text-sm font-bold uppercase tracking-wide ${
                  form.carded_or_loose === opt
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-border-base bg-surface-2 text-muted"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Quantity"
              value={form.quantity}
              onChange={(v) => set("quantity", v)}
              inputMode="numeric"
            />
            <TextField
              label="Card condition"
              value={form.card_condition}
              onChange={(v) => set("card_condition", v)}
              placeholder="Mint"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Paid (AUD)"
              value={form.purchase_price}
              onChange={(v) => set("purchase_price", v)}
              placeholder="4.00"
              inputMode="decimal"
            />
            <TextField
              label="Value now (AUD)"
              value={form.estimated_value}
              onChange={(v) => set("estimated_value", v)}
              placeholder="12.00"
              inputMode="decimal"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted">
                Purchase date
              </span>
              <input
                type="date"
                value={form.purchase_date}
                onChange={(e) => set("purchase_date", e.target.value)}
                className="h-12 w-full rounded-xl border border-border-base bg-surface-2 px-3.5"
              />
            </label>
            <TextField
              label="Store"
              value={form.purchase_location}
              onChange={(v) => set("purchase_location", v)}
              placeholder="Kmart"
            />
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">
              Storage location
            </span>
            <input
              type="text"
              list="storage-locations"
              value={form.storage_location}
              onChange={(e) => set("storage_location", e.target.value)}
              placeholder="Display Cabinet"
              className="h-12 w-full rounded-xl border border-border-base bg-surface-2 px-3.5 placeholder:text-faint focus:border-accent focus:outline-none"
            />
            <datalist id="storage-locations">
              {storageOptions.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          </label>
        </div>
      )}

      <button
        type="submit"
        disabled={!form.model_name.trim() || saving}
        className="h-14 w-full rounded-2xl bg-accent display-title text-xl text-white shadow-md shadow-black/30 active:scale-[0.99] disabled:opacity-50"
      >
        {saving ? "Saving…" : isEdit ? "Save changes" : "Add car"}
      </button>
    </form>
  );
}
