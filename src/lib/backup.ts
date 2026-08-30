import Papa from "papaparse";
import { APP_NAME } from "./config";
import { normalizeText } from "./normalize";
import {
  EMPTY_DATA,
  TABLE_NAMES,
  type VaultData,
  type Vehicle,
} from "./types";
import { newId, nowISO } from "./store/vault";

/**
 * Import/export. JSON is the full-fidelity backup (every table, restorable);
 * CSV is a human-friendly flat view (one row per owned copy).
 */

export interface BackupFile {
  app: string;
  version: number;
  exported_at: string;
  data: VaultData;
}

export function buildBackup(data: VaultData): BackupFile {
  return {
    app: APP_NAME,
    version: 1,
    exported_at: nowISO(),
    data,
  };
}

export interface ImportPreview {
  data: VaultData;
  counts: Record<string, number>;
  /** Vehicles in the import that look like existing ones. */
  likelyDuplicates: Array<{ incoming: Vehicle; existing: Vehicle }>;
  errors: string[];
}

/** Validate a parsed JSON backup and diff it against current data. */
export function previewJsonImport(
  raw: unknown,
  current: VaultData,
): ImportPreview {
  const errors: string[] = [];
  const parsed = raw as Partial<BackupFile> | null;
  if (!parsed || typeof parsed !== "object") {
    return {
      data: EMPTY_DATA,
      counts: {},
      likelyDuplicates: [],
      errors: ["Not a valid backup file."],
    };
  }
  const dataIn = (parsed.data ?? parsed) as Record<string, unknown>;
  const tables = { ...EMPTY_DATA } as unknown as Record<string, unknown[]>;
  for (const table of TABLE_NAMES) {
    const rows = dataIn[table];
    if (rows === undefined) continue;
    if (!Array.isArray(rows)) {
      errors.push(`"${table}" is not a list — skipped.`);
      continue;
    }
    const valid = rows.filter(
      (r) =>
        r &&
        typeof r === "object" &&
        typeof (r as { id?: unknown }).id === "string",
    );
    if (valid.length !== rows.length) {
      errors.push(
        `${rows.length - valid.length} row(s) in "${table}" were invalid and skipped.`,
      );
    }
    tables[table] = valid;
  }
  const data = tables as unknown as VaultData;
  if (data.vehicles.length === 0 && errors.length === 0) {
    if (
      TABLE_NAMES.every((t) => (data[t] as unknown[]).length === 0)
    ) {
      errors.push("The file contains no recognisable collection data.");
    }
  }
  for (const v of data.vehicles) {
    if (typeof v.model_name !== "string" || !v.model_name.trim()) {
      errors.push(`A vehicle row is missing a model name (id ${v.id}).`);
    }
  }
  const counts = Object.fromEntries(
    TABLE_NAMES.map((t) => [t, (data[t] as unknown[]).length]),
  );
  return {
    data,
    counts,
    likelyDuplicates: findLikelyDuplicates(data.vehicles, current.vehicles),
    errors,
  };
}

export function vehicleFingerprint(v: {
  model_name: string;
  colour?: string | null;
  release_year?: number | null;
}): string {
  return [
    normalizeText(v.model_name),
    normalizeText(v.colour ?? ""),
    v.release_year ?? "",
  ].join("|");
}

export function findLikelyDuplicates(
  incoming: Vehicle[],
  existing: Vehicle[],
): Array<{ incoming: Vehicle; existing: Vehicle }> {
  const existingIds = new Set(existing.map((v) => v.id));
  const byFingerprint = new Map<string, Vehicle>();
  for (const v of existing) byFingerprint.set(vehicleFingerprint(v), v);
  const result: Array<{ incoming: Vehicle; existing: Vehicle }> = [];
  for (const v of incoming) {
    if (existingIds.has(v.id)) continue; // same id = an update, not a dupe
    const match = byFingerprint.get(vehicleFingerprint(v));
    if (match) result.push({ incoming: v, existing: match });
  }
  return result;
}

// --- CSV -------------------------------------------------------------------

const CSV_COLUMNS = [
  "model_name",
  "manufacturer",
  "casting_name",
  "release_year",
  "series_name",
  "collector_number",
  "series_number",
  "mainline_number",
  "colour",
  "wheel_type",
  "base_variation",
  "country",
  "category",
  "flags",
  "current_value",
  "vehicle_notes",
  "carded_or_loose",
  "card_condition",
  "purchase_price",
  "purchase_date",
  "purchase_location",
  "storage_location",
  "copy_notes",
] as const;

export function exportCsv(data: VaultData): string {
  const rows: Record<string, string | number | null>[] = [];
  const liveVehicles = data.vehicles.filter((v) => !v.deleted_at);
  for (const v of liveVehicles) {
    const items = data.collection_items.filter((i) => i.vehicle_id === v.id);
    const flags = [
      v.is_mainline && "mainline",
      v.is_premium && "premium",
      v.is_treasure_hunt && "treasure_hunt",
      v.is_super_treasure_hunt && "super_treasure_hunt",
      v.is_chase && "chase",
      v.is_zamac && "zamac",
      v.is_rlc && "rlc",
      v.is_error && "error",
      v.is_custom && "custom",
    ]
      .filter(Boolean)
      .join(";");
    const base = {
      model_name: v.model_name,
      manufacturer: v.manufacturer,
      casting_name: v.casting_name,
      release_year: v.release_year,
      series_name: v.series_name,
      collector_number: v.collector_number,
      series_number: v.series_number,
      mainline_number: v.mainline_number,
      colour: v.colour,
      wheel_type: v.wheel_type,
      base_variation: v.base_variation,
      country: v.country,
      category: v.category,
      flags,
      current_value: v.current_value,
      vehicle_notes: v.notes,
    };
    if (items.length === 0) {
      rows.push({
        ...base,
        carded_or_loose: null,
        card_condition: null,
        purchase_price: null,
        purchase_date: null,
        purchase_location: null,
        storage_location: null,
        copy_notes: null,
      });
    }
    for (const i of items) {
      rows.push({
        ...base,
        carded_or_loose: i.carded_or_loose,
        card_condition: i.card_condition,
        purchase_price: i.purchase_price,
        purchase_date: i.purchase_date,
        purchase_location: i.purchase_location,
        storage_location: i.storage_location,
        copy_notes: i.notes,
      });
    }
  }
  return Papa.unparse(rows, { columns: [...CSV_COLUMNS] });
}

export interface CsvImportPreview {
  data: VaultData;
  vehicleCount: number;
  copyCount: number;
  likelyDuplicates: Array<{ incoming: Vehicle; existing: Vehicle }>;
  errors: string[];
}

/** Parse a CSV export back into vehicles + copies (grouped by identity). */
export function previewCsvImport(
  csvText: string,
  current: VaultData,
): CsvImportPreview {
  const errors: string[] = [];
  const parsed = Papa.parse<Record<string, string>>(csvText.trim(), {
    header: true,
    skipEmptyLines: true,
  });
  for (const err of parsed.errors.slice(0, 3)) {
    errors.push(`Row ${err.row}: ${err.message}`);
  }
  const data: VaultData = {
    ...EMPTY_DATA,
    vehicles: [],
    collection_items: [],
  };
  const byFingerprint = new Map<string, Vehicle>();
  const num = (s: string | undefined): number | null => {
    if (!s || !s.trim()) return null;
    const n = Number.parseFloat(s);
    return Number.isNaN(n) ? null : n;
  };
  const str = (s: string | undefined): string | null =>
    s && s.trim() ? s.trim() : null;

  let rowNum = 1;
  for (const row of parsed.data) {
    rowNum++;
    const model = str(row.model_name);
    if (!model) {
      errors.push(`Row ${rowNum}: missing model_name — skipped.`);
      continue;
    }
    const year = num(row.release_year);
    const fp = vehicleFingerprint({
      model_name: model,
      colour: str(row.colour),
      release_year: year,
    });
    let vehicle = byFingerprint.get(fp);
    if (!vehicle) {
      const flags = (row.flags ?? "").split(/[;,]/).map((f) => f.trim());
      const ts = nowISO();
      vehicle = {
        id: newId(),
        user_id: null,
        model_name: model,
        manufacturer: str(row.manufacturer),
        casting_name: str(row.casting_name),
        release_year: year,
        series_name: str(row.series_name),
        collector_number: str(row.collector_number),
        series_number: str(row.series_number),
        mainline_number: str(row.mainline_number),
        colour: str(row.colour),
        wheel_type: str(row.wheel_type),
        base_variation: str(row.base_variation),
        country: str(row.country),
        category: str(row.category),
        is_mainline: flags.includes("mainline"),
        is_premium: flags.includes("premium"),
        is_treasure_hunt: flags.includes("treasure_hunt"),
        is_super_treasure_hunt: flags.includes("super_treasure_hunt"),
        is_chase: flags.includes("chase"),
        is_zamac: flags.includes("zamac"),
        is_rlc: flags.includes("rlc"),
        is_error: flags.includes("error"),
        is_custom: flags.includes("custom"),
        notes: str(row.vehicle_notes),
        current_value: num(row.current_value),
        is_sample: false,
        deleted_at: null,
        created_at: ts,
        updated_at: ts,
      };
      byFingerprint.set(fp, vehicle);
      data.vehicles.push(vehicle);
    }
    const cardedOrLoose = str(row.carded_or_loose);
    if (cardedOrLoose) {
      const ts = nowISO();
      data.collection_items.push({
        id: newId(),
        user_id: null,
        vehicle_id: vehicle.id,
        carded_or_loose: cardedOrLoose === "loose" ? "loose" : "carded",
        condition: null,
        card_condition: str(row.card_condition),
        purchase_price: num(row.purchase_price),
        purchase_date: str(row.purchase_date),
        purchase_location: str(row.purchase_location),
        storage_location: str(row.storage_location),
        notes: str(row.copy_notes),
        is_sample: false,
        created_at: ts,
        updated_at: ts,
      });
    }
  }
  return {
    data,
    vehicleCount: data.vehicles.length,
    copyCount: data.collection_items.length,
    likelyDuplicates: findLikelyDuplicates(data.vehicles, current.vehicles),
    errors,
  };
}

export function downloadFile(
  filename: string,
  content: string,
  mime: string,
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
