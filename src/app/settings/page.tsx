"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { setLocalModeChosen } from "@/components/Providers";
import { PageHeader } from "@/components/PageHeader";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  ChartIcon,
  ChevronRightIcon,
  DownloadIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon,
} from "@/components/ui/Icons";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { clearDownloadedCatalog, updateCatalogFromWiki } from "@/lib/catalog/wiki";
import { loadCatalogMeta, type CatalogMeta } from "@/lib/db/local";
import {
  buildBackup,
  downloadFile,
  exportCsv,
  previewCsvImport,
  previewJsonImport,
  type CsvImportPreview,
  type ImportPreview,
} from "@/lib/backup";
import { APP_NAME, DEFAULT_CURRENCY } from "@/lib/config";
import { useVault } from "@/lib/store/vault";
import { applyTheme, storedTheme } from "@/lib/theme";

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border-base bg-surface">
      <h2 className="border-b border-border-base px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function SettingsPage() {
  const store = useVault();
  const data = useVault((s) => s.data);
  const user = useVault((s) => s.user);
  const supabaseEnabled = useVault((s) => s.supabaseEnabled);
  const online = useVault((s) => s.online);
  const pendingCount = useVault((s) => s.pendingCount);
  const lastSyncAt = useVault((s) => s.lastSyncAt);
  const syncError = useVault((s) => s.syncError);
  const { toast } = useToast();

  const [theme, setTheme] = useState<"dark" | "light">(() =>
    typeof document === "undefined" ? "dark" : storedTheme(),
  );
  const [newLocation, setNewLocation] = useState("");
  const [deleteLocation, setDeleteLocation] = useState<string | null>(null);
  const [confirmRemoveSample, setConfirmRemoveSample] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [jsonPreview, setJsonPreview] = useState<ImportPreview | null>(null);
  const [csvPreview, setCsvPreview] = useState<CsvImportPreview | null>(null);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  // Release catalog download (from the Hot Wheels Wiki, on-device)
  const [catalogMeta, setCatalogMeta] = useState<CatalogMeta | null>(null);
  const [catalogProgress, setCatalogProgress] = useState<{
    done: number;
    total: number;
    name: string;
  } | null>(null);

  useEffect(() => {
    void loadCatalogMeta().then(setCatalogMeta);
  }, []);

  async function handleCatalogUpdate() {
    if (catalogProgress) return;
    setCatalogProgress({ done: 0, total: 0, name: "Finding every casting…" });
    try {
      const result = await updateCatalogFromWiki((done, total, name) =>
        setCatalogProgress({ done, total, name }),
      );
      setCatalogMeta(await loadCatalogMeta());
      toast(
        `Catalog complete — ${result.releases} releases across ${result.castings} castings`,
      );
      if (result.failures > 0) {
        toast(`${result.failures} pages couldn't be fetched — run again to retry`, "info");
      }
    } catch {
      toast(
        "Couldn't reach the Hot Wheels Wiki — check your connection (not available in the preview)",
        "error",
      );
    } finally {
      setCatalogProgress(null);
    }
  }

  async function handleCatalogReset() {
    await clearDownloadedCatalog();
    setCatalogMeta(await loadCatalogMeta());
    toast("Downloaded catalog cleared");
  }

  const hasSampleData = data.vehicles.some((v) => v.is_sample);

  function switchTheme(next: "dark" | "light") {
    setTheme(next);
    applyTheme(next);
  }

  async function handleJsonFile(file: File) {
    try {
      const text = await file.text();
      setJsonPreview(previewJsonImport(JSON.parse(text), data));
    } catch {
      toast("That file isn't valid JSON.", "error");
    }
  }

  async function handleCsvFile(file: File) {
    const text = await file.text();
    setCsvPreview(previewCsvImport(text, data));
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div>
      <PageHeader title="Settings" back />
      <div className="space-y-4 px-4 pb-8 pt-4">
        <SectionCard title="Profile">
          <div className="px-4 py-3">
            {user ? (
              <>
                <p className="text-sm font-medium">{user.email}</p>
                <p className="mt-0.5 text-xs text-muted">
                  Signed in — collection syncs to Supabase
                </p>
              </>
            ) : supabaseEnabled ? (
              <>
                <p className="text-sm font-medium">Local mode</p>
                <p className="mt-0.5 text-xs text-muted">
                  Data is stored only on this device.
                </p>
                <Link
                  href="/login"
                  className="mt-2 inline-flex h-10 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-white"
                >
                  Sign in to sync
                </Link>
              </>
            ) : (
              <>
                <p className="text-sm font-medium">Local mode</p>
                <p className="mt-0.5 text-xs text-muted">
                  Supabase isn&apos;t configured yet, so your collection lives
                  only on this device. Add the environment keys and redeploy to
                  enable cloud sync — see the README.
                </p>
              </>
            )}
          </div>
        </SectionCard>

        <SectionCard title="Appearance">
          <div className="flex gap-2 px-4 py-3" role="group" aria-label="Theme">
            {(["dark", "light"] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={theme === t}
                onClick={() => switchTheme(t)}
                className={`h-11 flex-1 rounded-xl border text-sm font-semibold capitalize ${
                  theme === t
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-border-base bg-surface-2 text-muted"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="Currency">
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-sm">Display currency</span>
            <span className="rounded-lg bg-surface-2 px-3 py-1 text-sm font-semibold">
              {DEFAULT_CURRENCY}
            </span>
          </div>
        </SectionCard>

        <SectionCard title="Storage locations">
          <div className="divide-y divide-border-base">
            {data.storage_locations.map((loc) => (
              <div
                key={loc.id}
                className="flex items-center justify-between gap-3 px-4 py-2.5"
              >
                <span className="text-sm">{loc.name}</span>
                <button
                  type="button"
                  aria-label={`Delete ${loc.name}`}
                  onClick={() => setDeleteLocation(loc.id)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-faint active:text-danger"
                >
                  <TrashIcon size={16} />
                </button>
              </div>
            ))}
            <form
              className="flex items-center gap-2 px-4 py-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newLocation.trim()) return;
                store.addStorageLocation(newLocation);
                setNewLocation("");
                toast("Location added");
              }}
            >
              <input
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder="New location (e.g. Box C)"
                aria-label="New storage location"
                className="h-11 flex-1 rounded-xl border border-border-base bg-surface-2 px-3 text-sm placeholder:text-faint focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add location"
                disabled={!newLocation.trim()}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-white disabled:opacity-40"
              >
                <PlusIcon size={18} />
              </button>
            </form>
          </div>
        </SectionCard>

        <SectionCard title="Backup">
          <div className="divide-y divide-border-base">
            <button
              type="button"
              onClick={() => {
                downloadFile(
                  `hot-wheels-vault-backup-${today}.json`,
                  JSON.stringify(buildBackup(data), null, 2),
                  "application/json",
                );
                toast("Backup exported");
              }}
              className="flex w-full items-center gap-3 px-4 py-3 text-sm font-medium active:bg-surface-2"
            >
              <DownloadIcon size={18} className="text-muted" />
              Export full backup (JSON)
            </button>
            <button
              type="button"
              onClick={() => {
                downloadFile(
                  `hot-wheels-vault-${today}.csv`,
                  exportCsv(data),
                  "text/csv",
                );
                toast("CSV exported");
              }}
              className="flex w-full items-center gap-3 px-4 py-3 text-sm font-medium active:bg-surface-2"
            >
              <DownloadIcon size={18} className="text-muted" />
              Export collection (CSV)
            </button>
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="flex w-full items-center gap-3 px-4 py-3 text-sm font-medium active:bg-surface-2"
            >
              <UploadIcon size={18} className="text-muted" />
              Import backup (JSON)
            </button>
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="flex w-full items-center gap-3 px-4 py-3 text-sm font-medium active:bg-surface-2"
            >
              <UploadIcon size={18} className="text-muted" />
              Import collection (CSV)
            </button>
          </div>
          <input
            ref={jsonInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleJsonFile(f);
              e.target.value = "";
            }}
          />
          <input
            ref={csvInputRef}
            type="file"
            accept="text/csv,.csv"
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleCsvFile(f);
              e.target.value = "";
            }}
          />
        </SectionCard>

        <SectionCard title="Sample data">
          <div className="divide-y divide-border-base">
            {!hasSampleData ? (
              <button
                type="button"
                onClick={() => {
                  store.loadSampleData();
                  toast("Sample collection loaded");
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-sm font-medium active:bg-surface-2"
              >
                <PlusIcon size={18} className="text-muted" />
                Load sample collection
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRemoveSample(true)}
                className="flex w-full items-center gap-3 px-4 py-3 text-sm font-medium text-danger active:bg-surface-2"
              >
                <TrashIcon size={18} />
                Remove sample data
              </button>
            )}
          </div>
        </SectionCard>

        <SectionCard title="Release catalog">
          <div className="px-4 py-3">
            <p className="text-sm">
              {catalogMeta && catalogMeta.releases > 0
                ? `${catalogMeta.releases.toLocaleString()} releases · ${(catalogMeta.castings ?? 0).toLocaleString()} castings downloaded` +
                  (catalogMeta.total && (catalogMeta.fetched?.length ?? 0) < catalogMeta.total
                    ? ` · ${catalogMeta.fetched?.length ?? 0}/${catalogMeta.total} pages crawled`
                    : "") +
                  ` · ${new Date(catalogMeta.updated_at).toLocaleDateString("en-AU")}`
                : "Starter catalog only — download the complete Hot Wheels database (every casting on the community wiki: names, series, numbers and photos)."}
            </p>
            <button
              type="button"
              onClick={() => void handleCatalogUpdate()}
              disabled={catalogProgress !== null}
              className="mt-2 h-11 w-full rounded-xl border border-border-strong bg-surface-2 text-sm font-semibold disabled:opacity-60"
            >
              {catalogProgress
                ? catalogProgress.total > 0
                  ? `Downloading ${catalogProgress.done.toLocaleString()}/${catalogProgress.total.toLocaleString()} — ${catalogProgress.name}`
                  : catalogProgress.name
                : catalogMeta &&
                    catalogMeta.total &&
                    (catalogMeta.fetched?.length ?? 0) < catalogMeta.total
                  ? "Continue download"
                  : catalogMeta && catalogMeta.releases > 0
                    ? "Check for new releases"
                    : "Download every casting (Hot Wheels Wiki)"}
            </button>
            {catalogMeta && catalogMeta.releases > 0 && !catalogProgress && (
              <button
                type="button"
                onClick={() => void handleCatalogReset()}
                className="mt-2 w-full text-center text-xs font-medium text-faint underline underline-offset-2"
              >
                Clear downloaded catalog and start over
              </button>
            )}
            {process.env.NEXT_PUBLIC_PREVIEW_BUILD && (
              <p className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-xs leading-relaxed text-warning">
                This embedded preview runs in a sandbox that blocks outside
                connections, so the wiki download and its photos can&apos;t
                load here. Deploy the app (see the README) to get the full
                database with pictures.
              </p>
            )}
            <p className="mt-2 text-xs leading-relaxed text-faint">
              Crawls every casting page on the wiki (thousands — the first run
              takes a few minutes) in batches; progress is saved, so you can
              leave and continue later. Data and photos are CC-BY-SA from
              hotwheels.fandom.com and its contributors.
            </p>
          </div>
        </SectionCard>

        <SectionCard title="Database & sync">
          <div className="space-y-1 px-4 py-3 text-sm">
            <p className="flex justify-between">
              <span className="text-muted">Connection</span>
              <span className={online ? "text-success" : "text-warning"}>
                {online ? "Online" : "Offline"}
              </span>
            </p>
            <p className="flex justify-between">
              <span className="text-muted">Cloud sync</span>
              <span>
                {supabaseEnabled
                  ? user
                    ? "On (Supabase)"
                    : "Available — sign in"
                  : "Not configured"}
              </span>
            </p>
            <p className="flex justify-between">
              <span className="text-muted">Pending changes</span>
              <span>{pendingCount}</span>
            </p>
            <p className="flex justify-between">
              <span className="text-muted">Last sync</span>
              <span>
                {lastSyncAt
                  ? new Date(lastSyncAt).toLocaleString("en-AU")
                  : "Never"}
              </span>
            </p>
            {syncError && (
              <p className="rounded-lg bg-danger/10 px-2 py-1 text-xs text-danger">
                {syncError}
              </p>
            )}
            {supabaseEnabled && user && (
              <button
                type="button"
                onClick={() => {
                  void store.refresh();
                  toast("Sync started");
                }}
                className="mt-1 h-10 w-full rounded-xl border border-border-strong bg-surface-2 text-sm font-semibold"
              >
                Sync now
              </button>
            )}
          </div>
        </SectionCard>

        <Link
          href="/stats"
          className="flex items-center justify-between rounded-2xl border border-border-base bg-surface px-4 py-3.5 active:bg-surface-2"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <ChartIcon size={18} className="text-muted" />
            Statistics
          </span>
          <ChevronRightIcon size={18} className="text-faint" />
        </Link>

        <SectionCard title="About">
          <div className="px-4 py-3 text-sm text-muted">
            <p className="font-semibold text-foreground">{APP_NAME}</p>
            <p className="mt-1 text-xs leading-relaxed">
              Personal Hot Wheels collection manager. Install it from
              Safari&apos;s Share menu → &ldquo;Add to Home Screen&rdquo; for
              the full app experience.
            </p>
          </div>
        </SectionCard>

        {user && (
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="h-12 w-full rounded-2xl border border-danger/40 bg-danger/10 font-semibold text-danger"
          >
            Log out
          </button>
        )}
      </div>

      {/* Import previews */}
      {jsonPreview && (
        <Sheet open onClose={() => setJsonPreview(null)} title="Import backup">
          <ImportPreviewBody
            errors={jsonPreview.errors}
            counts={Object.entries(jsonPreview.counts)
              .filter(([, n]) => n > 0)
              .map(([t, n]) => `${n} ${t.replace(/_/g, " ")}`)}
            duplicates={jsonPreview.likelyDuplicates.map(
              (d) => d.incoming.model_name,
            )}
            mode={importMode}
            onModeChange={setImportMode}
            disabled={jsonPreview.errors.length > 0 && jsonPreview.data.vehicles.length === 0}
            onConfirm={() => {
              const result = store.importData(jsonPreview.data, importMode);
              setJsonPreview(null);
              toast(
                `Imported — ${result.added} added, ${result.updated} updated`,
              );
            }}
          />
        </Sheet>
      )}
      {csvPreview && (
        <Sheet open onClose={() => setCsvPreview(null)} title="Import CSV">
          <ImportPreviewBody
            errors={csvPreview.errors}
            counts={[
              `${csvPreview.vehicleCount} releases`,
              `${csvPreview.copyCount} copies`,
            ]}
            duplicates={csvPreview.likelyDuplicates.map(
              (d) => d.incoming.model_name,
            )}
            mode={importMode}
            onModeChange={setImportMode}
            disabled={csvPreview.vehicleCount === 0}
            onConfirm={() => {
              const result = store.importData(csvPreview.data, importMode);
              setCsvPreview(null);
              toast(
                `Imported — ${result.added} added, ${result.updated} updated`,
              );
            }}
          />
        </Sheet>
      )}

      <ConfirmDialog
        open={deleteLocation !== null}
        title="Delete storage location?"
        message="Cars referencing it keep their current text — only the saved name is removed."
        onCancel={() => setDeleteLocation(null)}
        onConfirm={() => {
          if (deleteLocation) store.deleteStorageLocation(deleteLocation);
          setDeleteLocation(null);
        }}
      />
      <ConfirmDialog
        open={confirmRemoveSample}
        title="Remove sample data?"
        message="All sample cars, wishlist entries and valuations will be deleted. Your own entries are untouched."
        onCancel={() => setConfirmRemoveSample(false)}
        onConfirm={() => {
          store.removeSampleData();
          setConfirmRemoveSample(false);
          toast("Sample data removed");
        }}
      />
      <ConfirmDialog
        open={confirmLogout}
        title="Log out?"
        message="Your collection stays safely in the cloud and cached on this device."
        confirmLabel="Log out"
        destructive={false}
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          setLocalModeChosen(false);
          void store.signOut();
        }}
      />
    </div>
  );
}

function ImportPreviewBody({
  errors,
  counts,
  duplicates,
  mode,
  onModeChange,
  disabled,
  onConfirm,
}: {
  errors: string[];
  counts: string[];
  duplicates: string[];
  mode: "merge" | "replace";
  onModeChange: (m: "merge" | "replace") => void;
  disabled: boolean;
  onConfirm: () => void;
}) {
  return (
    <div className="space-y-4 pb-4">
      <div>
        <h3 className="text-sm font-semibold">This file contains</h3>
        <ul className="mt-1 text-sm text-muted">
          {counts.map((c) => (
            <li key={c}>• {c}</li>
          ))}
        </ul>
      </div>
      {errors.length > 0 && (
        <div className="rounded-xl bg-danger/10 p-3">
          <p className="text-xs font-bold uppercase text-danger">Issues</p>
          <ul className="mt-1 space-y-0.5 text-xs text-danger">
            {errors.slice(0, 5).map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}
      {duplicates.length > 0 && (
        <div className="rounded-xl bg-warning-soft p-3">
          <p className="text-xs font-bold uppercase text-warning">
            Likely duplicates of cars you own
          </p>
          <ul className="mt-1 space-y-0.5 text-xs text-muted">
            {duplicates.slice(0, 6).map((d, i) => (
              <li key={i}>{d}</li>
            ))}
            {duplicates.length > 6 && <li>…and {duplicates.length - 6} more</li>}
          </ul>
          <p className="mt-1.5 text-xs text-muted">
            They&apos;ll be imported as separate entries — review them
            afterwards.
          </p>
        </div>
      )}
      <div>
        <h3 className="mb-1.5 text-sm font-semibold">Import mode</h3>
        <div className="flex gap-2" role="group" aria-label="Import mode">
          <button
            type="button"
            aria-pressed={mode === "merge"}
            onClick={() => onModeChange("merge")}
            className={`h-11 flex-1 rounded-xl border text-sm font-semibold ${
              mode === "merge"
                ? "border-accent bg-accent-soft text-accent"
                : "border-border-base bg-surface-2 text-muted"
            }`}
          >
            Merge (safe)
          </button>
          <button
            type="button"
            aria-pressed={mode === "replace"}
            onClick={() => onModeChange("replace")}
            className={`h-11 flex-1 rounded-xl border text-sm font-semibold ${
              mode === "replace"
                ? "border-danger bg-danger/10 text-danger"
                : "border-border-base bg-surface-2 text-muted"
            }`}
          >
            Replace everything
          </button>
        </div>
        {mode === "replace" && (
          <p className="mt-1.5 text-xs text-danger">
            Replace deletes your current collection first. Export a backup
            before doing this.
          </p>
        )}
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onConfirm}
        className="h-12 w-full rounded-2xl bg-accent font-bold text-white disabled:opacity-50"
      >
        Import
      </button>
    </div>
  );
}
