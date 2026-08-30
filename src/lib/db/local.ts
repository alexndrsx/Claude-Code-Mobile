import { createStore, get, set, del, keys } from "idb-keyval";
import { EMPTY_DATA, type VaultData } from "../types";
import type { OutboxOp } from "../sync/outbox";

/**
 * Local persistence in IndexedDB. This is the always-available copy of the
 * collection: the app reads from here instantly on startup (works offline),
 * and the sync engine reconciles it with Supabase when a connection exists.
 */

const idb =
  typeof indexedDB !== "undefined"
    ? createStore("hot-wheels-vault", "kv")
    : null;

const DATA_KEY = "data";
const OUTBOX_KEY = "outbox";
const META_KEY = "meta";

export interface LocalMeta {
  lastSyncAt: string | null;
  /** Set once local pre-login rows have been claimed by a signed-in user. */
  claimedByUser: string | null;
}

export async function loadLocalData(): Promise<VaultData> {
  if (!idb) return EMPTY_DATA;
  const data = await get<VaultData>(DATA_KEY, idb);
  if (!data) return EMPTY_DATA;
  return { ...EMPTY_DATA, ...data };
}

export async function saveLocalData(data: VaultData): Promise<void> {
  if (!idb) return;
  await set(DATA_KEY, data, idb);
}

export async function loadOutbox(): Promise<OutboxOp[]> {
  if (!idb) return [];
  return (await get<OutboxOp[]>(OUTBOX_KEY, idb)) ?? [];
}

export async function saveOutbox(ops: OutboxOp[]): Promise<void> {
  if (!idb) return;
  await set(OUTBOX_KEY, ops, idb);
}

export async function loadMeta(): Promise<LocalMeta> {
  if (!idb) return { lastSyncAt: null, claimedByUser: null };
  return (
    (await get<LocalMeta>(META_KEY, idb)) ?? {
      lastSyncAt: null,
      claimedByUser: null,
    }
  );
}

export async function saveMeta(meta: LocalMeta): Promise<void> {
  if (!idb) return;
  await set(META_KEY, meta, idb);
}

// --- downloaded release catalog --------------------------------------------

const CATALOG_KEY = "catalog-rows";
const CATALOG_META_KEY = "catalog-meta";

export interface CatalogMeta {
  updated_at: string;
  releases: number;
  castings?: number;
  /** Casting pages already crawled (lets an interrupted download resume). */
  fetched?: string[];
  /** Total casting pages discovered on the last run. */
  total?: number;
}

// Typed loosely here to avoid a dependency cycle with the catalog module.
export async function loadCatalogRows<T>(): Promise<T[] | null> {
  if (!idb) return null;
  return (await get<T[]>(CATALOG_KEY, idb)) ?? null;
}

export async function saveCatalogRows<T>(rows: T[]): Promise<void> {
  if (!idb) return;
  await set(CATALOG_KEY, rows, idb);
}

export async function loadCatalogMeta(): Promise<CatalogMeta | null> {
  if (!idb) return null;
  return (await get<CatalogMeta>(CATALOG_META_KEY, idb)) ?? null;
}

export async function saveCatalogMeta(meta: CatalogMeta): Promise<void> {
  if (!idb) return;
  await set(CATALOG_META_KEY, meta, idb);
}

// --- image blobs -----------------------------------------------------------

const blobKey = (id: string) => `blob:${id}`;

export async function saveBlob(id: string, blob: Blob): Promise<void> {
  if (!idb) return;
  await set(blobKey(id), blob, idb);
}

export async function loadBlob(id: string): Promise<Blob | null> {
  if (!idb) return null;
  return (await get<Blob>(blobKey(id), idb)) ?? null;
}

export async function deleteBlob(id: string): Promise<void> {
  if (!idb) return;
  await del(blobKey(id), idb);
}

export async function wipeLocal(): Promise<void> {
  if (!idb) return;
  const allKeys = await keys(idb);
  await Promise.all(allKeys.map((k) => del(k, idb)));
}
