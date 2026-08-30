import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase, IMAGE_BUCKET } from "../supabase/client";
import { loadBlob } from "../db/local";
import type { OutboxOp } from "./outbox";
import {
  TABLE_NAMES,
  type TableName,
  type VaultData,
  type VehicleImage,
} from "../types";

/**
 * Sync engine: replays the outbox against Supabase and pulls the remote
 * snapshot. Deliberately simple — ordered replay + last-write-wins pull —
 * rather than a distributed-systems science project.
 */

export interface FlushResult {
  ok: boolean;
  /** Ops that were applied and can be removed from the outbox. */
  applied: string[];
  /** Patches to apply to local rows (e.g. uploaded image URLs). */
  imagePatches: Array<{
    id: string;
    patch: Partial<VehicleImage>;
  }>;
  error?: string;
}

function rowForTable(data: VaultData, table: TableName, rowId: string) {
  return (data[table] as Array<{ id: string }>).find((r) => r.id === rowId);
}

export async function flushOutbox(
  ops: OutboxOp[],
  data: VaultData,
  userId: string,
): Promise<FlushResult> {
  const supabase = getSupabase();
  if (!supabase) return { ok: false, applied: [], imagePatches: [] };

  const applied: string[] = [];
  const imagePatches: FlushResult["imagePatches"] = [];

  for (const op of ops) {
    try {
      if (op.kind === "upsert") {
        const row = rowForTable(data, op.table, op.rowId);
        if (!row) {
          applied.push(op.id); // row has since been removed locally
          continue;
        }
        const payload = sanitizeForRemote(op.table, row, userId);
        const { error } = await supabase.from(op.table).upsert(payload);
        if (error) throw new Error(error.message);
        applied.push(op.id);
      } else if (op.kind === "delete") {
        const { error } = await supabase
          .from(op.table)
          .delete()
          .eq("id", op.rowId);
        if (error) throw new Error(error.message);
        applied.push(op.id);
      } else {
        const patch = await uploadImage(supabase, op.imageId, data, userId);
        if (patch) imagePatches.push(patch);
        applied.push(op.id);
      }
    } catch (e) {
      // Stop at the first failure to preserve ordering; retry later.
      return {
        ok: false,
        applied,
        imagePatches,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }
  return { ok: true, applied, imagePatches };
}

/** Strip local-only fields and stamp ownership before sending to Postgres. */
function sanitizeForRemote(
  table: TableName,
  row: Record<string, unknown>,
  userId: string,
): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...row, user_id: userId };
  if (table === "vehicle_images") {
    delete copy.local_blob_key;
  }
  return copy;
}

async function uploadImage(
  supabase: SupabaseClient,
  imageId: string,
  data: VaultData,
  userId: string,
): Promise<{ id: string; patch: Partial<VehicleImage> } | null> {
  const image = data.vehicle_images.find((i) => i.id === imageId);
  if (!image || !image.local_blob_key) return null;
  const blob = await loadBlob(image.local_blob_key);
  if (!blob) return null;

  const path = `${userId}/${imageId}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(IMAGE_BUCKET)
    .upload(path, blob, { contentType: "image/jpeg", upsert: true });
  if (uploadError) throw new Error(uploadError.message);

  const { data: urlData } = supabase.storage
    .from(IMAGE_BUCKET)
    .getPublicUrl(path);

  const patch: Partial<VehicleImage> = {
    storage_path: path,
    image_url: urlData.publicUrl,
  };
  const { error } = await supabase
    .from("vehicle_images")
    .update({ storage_path: path, image_url: urlData.publicUrl })
    .eq("id", imageId);
  // The row may not exist remotely yet if its upsert is later in the queue;
  // the upsert will then carry the patched fields.
  if (error) throw new Error(error.message);
  return { id: imageId, patch };
}

/** Pull the full remote snapshot. Personal collections are small enough. */
export async function pullAll(): Promise<VaultData | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const result = {} as Record<TableName, unknown[]>;
  for (const table of TABLE_NAMES) {
    const { data, error } = await supabase.from(table).select("*");
    if (error) throw new Error(`${table}: ${error.message}`);
    result[table] = data ?? [];
  }
  const snapshot = result as unknown as VaultData;
  // Restore the client-only field so the type stays consistent.
  snapshot.vehicle_images = snapshot.vehicle_images.map((i) => ({
    ...i,
    local_blob_key: i.local_blob_key ?? null,
  }));
  return snapshot;
}

/**
 * Merge a pulled remote snapshot with local data. Remote wins, except rows
 * that still have pending outbox ops (their local edits haven't landed yet).
 */
export function mergeRemote(
  local: VaultData,
  remote: VaultData,
  pending: OutboxOp[],
): VaultData {
  const pendingKeys = new Set(
    pending.flatMap((op) =>
      op.kind === "upload_image"
        ? [`vehicle_images:${op.imageId}`]
        : [`${op.table}:${op.rowId}`],
    ),
  );
  const merged = {} as Record<TableName, unknown[]>;
  for (const table of TABLE_NAMES) {
    const remoteRows = remote[table] as unknown as Array<
      Record<string, unknown>
    >;
    const localRows = local[table] as unknown as Array<Record<string, unknown>>;
    const byId = new Map<string, Record<string, unknown>>();
    for (const r of remoteRows) byId.set(r.id as string, r);
    for (const l of localRows) {
      const key = `${table}:${l.id as string}`;
      if (pendingKeys.has(key)) {
        byId.set(l.id as string, l);
      } else if (table === "vehicle_images" && byId.has(l.id as string)) {
        // Keep the local blob reference for offline display.
        const remoteRow = byId.get(l.id as string)!;
        byId.set(l.id as string, {
          ...remoteRow,
          local_blob_key: l.local_blob_key ?? null,
        });
      }
    }
    // Rows that exist only locally, have no pending op, and were never synced
    // (no user_id) are kept — they'll be claimed and pushed separately.
    for (const l of localRows) {
      if (!byId.has(l.id as string) && !l.user_id) {
        byId.set(l.id as string, l);
      }
    }
    merged[table] = [...byId.values()];
  }
  return merged as unknown as VaultData;
}
