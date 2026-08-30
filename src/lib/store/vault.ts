"use client";

import { create } from "zustand";
import { DEFAULT_CURRENCY } from "../config";
import {
  loadLocalData,
  loadMeta,
  loadOutbox,
  saveBlob,
  deleteBlob,
  saveLocalData,
  saveMeta,
  saveOutbox,
} from "../db/local";
import { compressImage } from "../images";
import { getSupabase, isSupabaseConfigured } from "../supabase/client";
import { flushOutbox, mergeRemote, pullAll } from "../sync/engine";
import { compactOutbox, type OutboxOp } from "../sync/outbox";
import {
  EMPTY_DATA,
  TABLE_NAMES,
  type CollectionItem,
  type StorageLocation,
  type TableName,
  type Valuation,
  type VaultData,
  type Vehicle,
  type VehicleImage,
  type WishlistItem,
  type WishlistPriority,
} from "../types";

export const nowISO = () => new Date().toISOString();
export const newId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// Module-level sync internals (not reactive state).
let outbox: OutboxOp[] = [];
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let hydrateStarted = false;

export interface VaultUser {
  id: string;
  email: string | null;
}

interface VaultState {
  data: VaultData;
  hydrated: boolean;
  online: boolean;
  syncing: boolean;
  pendingCount: number;
  syncError: string | null;
  lastSyncAt: string | null;
  user: VaultUser | null;
  authReady: boolean;
  supabaseEnabled: boolean;

  hydrate: () => Promise<void>;
  refresh: () => Promise<void>;

  addVehicle: (input: Partial<Vehicle> & { model_name: string }) => Vehicle;
  updateVehicle: (id: string, patch: Partial<Vehicle>) => void;
  softDeleteVehicle: (id: string) => void;
  restoreVehicle: (id: string) => void;

  addItem: (
    vehicleId: string,
    input?: Partial<CollectionItem>,
  ) => CollectionItem;
  updateItem: (id: string, patch: Partial<CollectionItem>) => void;
  deleteItem: (id: string) => void;

  addImage: (vehicleId: string, file: File | Blob) => Promise<VehicleImage>;
  /** Attach a remote reference photo (e.g. from the release catalog). */
  addImageFromUrl: (vehicleId: string, url: string) => VehicleImage;
  deleteImage: (id: string) => void;
  setPrimaryImage: (id: string) => void;
  moveImage: (id: string, direction: -1 | 1) => void;

  setValuation: (vehicleId: string, value: number) => void;

  addWishlistItem: (
    input: Partial<WishlistItem> & { model_name: string },
  ) => WishlistItem;
  updateWishlistItem: (id: string, patch: Partial<WishlistItem>) => void;
  deleteWishlistItem: (id: string) => void;
  markAcquired: (
    wishlistId: string,
    opts?: {
      purchase_price?: number | null;
      purchase_location?: string | null;
      carded_or_loose?: "carded" | "loose";
    },
  ) => Vehicle | null;
  moveVehicleToWishlist: (vehicleId: string) => WishlistItem | null;

  addStorageLocation: (name: string) => StorageLocation;
  renameStorageLocation: (id: string, name: string) => void;
  deleteStorageLocation: (id: string) => void;

  loadSampleData: () => void;
  removeSampleData: () => void;
  importData: (
    data: VaultData,
    mode: "merge" | "replace",
  ) => { added: number; updated: number };

  signOut: () => Promise<void>;
}

function schedulePersist(get: () => VaultState) {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void saveLocalData(get().data);
    void saveOutbox(outbox);
  }, 250);
}

export const useVault = create<VaultState>((set, get) => {
  /** Apply a mutation locally and queue it for sync. */
  function mutate<T extends { id: string }>(
    table: TableName,
    kind: "upsert" | "delete",
    row: T,
  ) {
    set((state) => {
      const rows = state.data[table] as Array<{ id: string }>;
      let next: Array<{ id: string }>;
      if (kind === "delete") {
        next = rows.filter((r) => r.id !== row.id);
      } else {
        const idx = rows.findIndex((r) => r.id === row.id);
        next = idx === -1 ? [...rows, row] : rows.map((r) => (r.id === row.id ? row : r));
      }
      return {
        data: { ...state.data, [table]: next } as VaultData,
      };
    });
    outbox = compactOutbox([
      ...outbox,
      { id: newId(), kind, table, rowId: row.id, ts: nowISO() },
    ]);
    set({ pendingCount: outbox.length });
    schedulePersist(get);
    scheduleFlush();
  }

  function scheduleFlush(delay = 600) {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void doFlush();
    }, delay);
  }

  async function doFlush() {
    const { user, online, syncing } = get();
    if (!user || !online || syncing || outbox.length === 0) return;
    set({ syncing: true });
    try {
      const result = await flushOutbox(outbox, get().data, user.id);
      const appliedSet = new Set(result.applied);
      outbox = outbox.filter((op) => !appliedSet.has(op.id));
      if (result.imagePatches.length > 0) {
        set((state) => ({
          data: {
            ...state.data,
            vehicle_images: state.data.vehicle_images.map((img) => {
              const patch = result.imagePatches.find((p) => p.id === img.id);
              return patch ? { ...img, ...patch.patch } : img;
            }),
          },
        }));
      }
      set({
        pendingCount: outbox.length,
        syncError: result.ok ? null : (result.error ?? "Sync failed"),
        lastSyncAt: result.ok ? nowISO() : get().lastSyncAt,
      });
      schedulePersist(get);
      if (!result.ok) scheduleFlush(15000); // retry with backoff
    } finally {
      set({ syncing: false });
    }
  }

  /** Stamp un-owned local rows with the signed-in user and queue them. */
  function claimLocalRows(userId: string) {
    const data = get().data;
    const next = { ...data } as unknown as Record<string, unknown[]>;
    let changed = false;
    for (const table of TABLE_NAMES) {
      const rows = data[table] as Array<{ id: string; user_id: string | null }>;
      const claimed = rows.map((r) => {
        if (r.user_id) return r;
        changed = true;
        outbox.push({
          id: newId(),
          kind: "upsert",
          table,
          rowId: r.id,
          ts: nowISO(),
        });
        return { ...r, user_id: userId };
      });
      next[table] = claimed;
    }
    if (changed) {
      outbox = compactOutbox(outbox);
      set({ data: next as unknown as VaultData, pendingCount: outbox.length });
      schedulePersist(get);
    }
    // Re-queue uploads for images that never made it to storage.
    for (const img of get().data.vehicle_images) {
      if (img.local_blob_key && !img.storage_path) {
        if (
          !outbox.some(
            (op) => op.kind === "upload_image" && op.imageId === img.id,
          )
        ) {
          outbox.push({
            id: newId(),
            kind: "upload_image",
            imageId: img.id,
            ts: nowISO(),
          });
        }
      }
    }
    set({ pendingCount: outbox.length });
  }

  async function pullAndMerge() {
    const { user, online } = get();
    if (!user || !online) return;
    try {
      const remote = await pullAll();
      if (!remote) return;
      const merged = mergeRemote(get().data, remote, outbox);
      set({ data: merged, lastSyncAt: nowISO(), syncError: null });
      schedulePersist(get);
      void saveMeta({ lastSyncAt: nowISO(), claimedByUser: user.id });
    } catch (e) {
      set({ syncError: e instanceof Error ? e.message : String(e) });
    }
  }

  return {
    data: EMPTY_DATA,
    hydrated: false,
    online: true,
    syncing: false,
    pendingCount: 0,
    syncError: null,
    lastSyncAt: null,
    user: null,
    authReady: !isSupabaseConfigured,
    supabaseEnabled: isSupabaseConfigured,

    hydrate: async () => {
      if (hydrateStarted) return;
      hydrateStarted = true;

      const [data, savedOutbox, meta] = await Promise.all([
        loadLocalData(),
        loadOutbox(),
        loadMeta(),
      ]);
      outbox = savedOutbox;
      set({
        data,
        hydrated: true,
        pendingCount: outbox.length,
        lastSyncAt: meta.lastSyncAt,
        online: typeof navigator === "undefined" ? true : navigator.onLine,
      });

      window.addEventListener("online", () => {
        set({ online: true });
        scheduleFlush(100);
        void pullAndMerge();
      });
      window.addEventListener("offline", () => set({ online: false }));

      const supabase = getSupabase();
      if (supabase) {
        supabase.auth.onAuthStateChange((_event, session) => {
          const u = session?.user;
          const prev = get().user;
          set({
            user: u ? { id: u.id, email: u.email ?? null } : null,
            authReady: true,
          });
          if (u && u.id !== prev?.id) {
            claimLocalRows(u.id);
            void pullAndMerge().then(() => scheduleFlush(100));
          }
        });
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData.session) set({ authReady: true });
      }
    },

    refresh: async () => {
      await doFlush();
      await pullAndMerge();
    },

    addVehicle: (input) => {
      const ts = nowISO();
      const vehicle: Vehicle = {
        id: newId(),
        user_id: get().user?.id ?? null,
        manufacturer: null,
        casting_name: null,
        release_year: null,
        series_name: null,
        collector_number: null,
        series_number: null,
        mainline_number: null,
        colour: null,
        wheel_type: null,
        base_variation: null,
        country: null,
        category: null,
        is_mainline: false,
        is_premium: false,
        is_treasure_hunt: false,
        is_super_treasure_hunt: false,
        is_chase: false,
        is_zamac: false,
        is_rlc: false,
        is_error: false,
        is_custom: false,
        notes: null,
        current_value: null,
        is_sample: false,
        deleted_at: null,
        created_at: ts,
        updated_at: ts,
        ...input,
        model_name: input.model_name.trim(),
      };
      mutate("vehicles", "upsert", vehicle);
      return vehicle;
    },

    updateVehicle: (id, patch) => {
      const v = get().data.vehicles.find((x) => x.id === id);
      if (!v) return;
      mutate("vehicles", "upsert", { ...v, ...patch, updated_at: nowISO() });
    },

    softDeleteVehicle: (id) => {
      const v = get().data.vehicles.find((x) => x.id === id);
      if (!v) return;
      mutate("vehicles", "upsert", {
        ...v,
        deleted_at: nowISO(),
        updated_at: nowISO(),
      });
    },

    restoreVehicle: (id) => {
      const v = get().data.vehicles.find((x) => x.id === id);
      if (!v) return;
      mutate("vehicles", "upsert", {
        ...v,
        deleted_at: null,
        updated_at: nowISO(),
      });
    },

    addItem: (vehicleId, input = {}) => {
      const ts = nowISO();
      const item: CollectionItem = {
        id: newId(),
        user_id: get().user?.id ?? null,
        vehicle_id: vehicleId,
        carded_or_loose: "carded",
        condition: null,
        card_condition: null,
        purchase_price: null,
        purchase_date: null,
        purchase_location: null,
        storage_location: null,
        notes: null,
        is_sample: false,
        created_at: ts,
        updated_at: ts,
        ...input,
      };
      mutate("collection_items", "upsert", item);
      return item;
    },

    updateItem: (id, patch) => {
      const item = get().data.collection_items.find((x) => x.id === id);
      if (!item) return;
      mutate("collection_items", "upsert", {
        ...item,
        ...patch,
        updated_at: nowISO(),
      });
    },

    deleteItem: (id) => {
      mutate("collection_items", "delete", { id });
    },

    addImage: async (vehicleId, file) => {
      const compressed = await compressImage(file);
      const id = newId();
      const blobKey = id;
      await saveBlob(blobKey, compressed);
      const existing = get().data.vehicle_images.filter(
        (i) => i.vehicle_id === vehicleId,
      );
      const image: VehicleImage = {
        id,
        user_id: get().user?.id ?? null,
        vehicle_id: vehicleId,
        storage_path: null,
        image_url: null,
        local_blob_key: blobKey,
        sort_order: existing.length,
        is_primary: existing.length === 0,
        is_sample: false,
        created_at: nowISO(),
      };
      mutate("vehicle_images", "upsert", image);
      outbox.push({
        id: newId(),
        kind: "upload_image",
        imageId: id,
        ts: nowISO(),
      });
      set({ pendingCount: outbox.length });
      schedulePersist(get);
      return image;
    },

    addImageFromUrl: (vehicleId, url) => {
      const existing = get().data.vehicle_images.filter(
        (i) => i.vehicle_id === vehicleId,
      );
      const image: VehicleImage = {
        id: newId(),
        user_id: get().user?.id ?? null,
        vehicle_id: vehicleId,
        storage_path: null,
        image_url: url,
        local_blob_key: null,
        sort_order: existing.length,
        is_primary: existing.length === 0,
        is_sample: false,
        created_at: nowISO(),
      };
      mutate("vehicle_images", "upsert", image);
      return image;
    },

    deleteImage: (id) => {
      const img = get().data.vehicle_images.find((i) => i.id === id);
      if (!img) return;
      if (img.local_blob_key) void deleteBlob(img.local_blob_key);
      outbox = outbox.filter(
        (op) => !(op.kind === "upload_image" && op.imageId === id),
      );
      mutate("vehicle_images", "delete", { id });
      // Promote the next image to primary if needed.
      if (img.is_primary) {
        const next = get()
          .data.vehicle_images.filter((i) => i.vehicle_id === img.vehicle_id)
          .sort((a, b) => a.sort_order - b.sort_order)[0];
        if (next) {
          mutate("vehicle_images", "upsert", { ...next, is_primary: true });
        }
      }
    },

    setPrimaryImage: (id) => {
      const img = get().data.vehicle_images.find((i) => i.id === id);
      if (!img) return;
      for (const other of get().data.vehicle_images.filter(
        (i) => i.vehicle_id === img.vehicle_id,
      )) {
        if (other.is_primary !== (other.id === id)) {
          mutate("vehicle_images", "upsert", {
            ...other,
            is_primary: other.id === id,
          });
        }
      }
    },

    moveImage: (id, direction) => {
      const img = get().data.vehicle_images.find((i) => i.id === id);
      if (!img) return;
      const siblings = get()
        .data.vehicle_images.filter((i) => i.vehicle_id === img.vehicle_id)
        .sort((a, b) => a.sort_order - b.sort_order);
      const idx = siblings.findIndex((i) => i.id === id);
      const swapWith = siblings[idx + direction];
      if (!swapWith) return;
      mutate("vehicle_images", "upsert", {
        ...img,
        sort_order: swapWith.sort_order,
      });
      mutate("vehicle_images", "upsert", {
        ...swapWith,
        sort_order: img.sort_order,
      });
    },

    setValuation: (vehicleId, value) => {
      const valuation: Valuation = {
        id: newId(),
        user_id: get().user?.id ?? null,
        vehicle_id: vehicleId,
        value,
        currency: DEFAULT_CURRENCY,
        source: "manual",
        recorded_at: nowISO(),
      };
      mutate("valuations", "upsert", valuation);
      const v = get().data.vehicles.find((x) => x.id === vehicleId);
      if (v) {
        mutate("vehicles", "upsert", {
          ...v,
          current_value: value,
          updated_at: nowISO(),
        });
      }
    },

    addWishlistItem: (input) => {
      const ts = nowISO();
      const item: WishlistItem = {
        id: newId(),
        user_id: get().user?.id ?? null,
        vehicle_id: null,
        release_year: null,
        series_name: null,
        desired_variation: null,
        target_price: null,
        priority: "medium" as WishlistPriority,
        notes: null,
        is_sample: false,
        acquired_at: null,
        created_at: ts,
        updated_at: ts,
        ...input,
        model_name: input.model_name.trim(),
      };
      mutate("wishlist_items", "upsert", item);
      return item;
    },

    updateWishlistItem: (id, patch) => {
      const item = get().data.wishlist_items.find((x) => x.id === id);
      if (!item) return;
      mutate("wishlist_items", "upsert", {
        ...item,
        ...patch,
        updated_at: nowISO(),
      });
    },

    deleteWishlistItem: (id) => {
      mutate("wishlist_items", "delete", { id });
    },

    markAcquired: (wishlistId, opts = {}) => {
      const state = get();
      const wish = state.data.wishlist_items.find((w) => w.id === wishlistId);
      if (!wish) return null;

      let vehicle = wish.vehicle_id
        ? state.data.vehicles.find((v) => v.id === wish.vehicle_id)
        : undefined;
      if (!vehicle) {
        vehicle = state.addVehicle({
          model_name: wish.model_name,
          release_year: wish.release_year,
          series_name: wish.series_name,
          colour: wish.desired_variation,
          notes: wish.notes,
        });
      }
      state.addItem(vehicle.id, {
        carded_or_loose: opts.carded_or_loose ?? "carded",
        purchase_price: opts.purchase_price ?? null,
        purchase_location: opts.purchase_location ?? null,
        purchase_date: nowISO().slice(0, 10),
      });
      get().updateWishlistItem(wishlistId, {
        acquired_at: nowISO(),
        vehicle_id: vehicle.id,
      });
      return vehicle;
    },

    moveVehicleToWishlist: (vehicleId) => {
      const state = get();
      const vehicle = state.data.vehicles.find((v) => v.id === vehicleId);
      if (!vehicle) return null;
      const wish = state.addWishlistItem({
        model_name: vehicle.model_name,
        vehicle_id: vehicle.id,
        release_year: vehicle.release_year,
        series_name: vehicle.series_name,
        desired_variation: vehicle.colour,
        priority: "medium",
      });
      // Remove owned copies; the release entry stays for reference.
      for (const item of state.data.collection_items.filter(
        (i) => i.vehicle_id === vehicleId,
      )) {
        state.deleteItem(item.id);
      }
      return wish;
    },

    addStorageLocation: (name) => {
      const loc: StorageLocation = {
        id: newId(),
        user_id: get().user?.id ?? null,
        name: name.trim(),
        created_at: nowISO(),
      };
      mutate("storage_locations", "upsert", loc);
      return loc;
    },

    renameStorageLocation: (id, name) => {
      const loc = get().data.storage_locations.find((l) => l.id === id);
      if (!loc) return;
      const oldName = loc.name;
      mutate("storage_locations", "upsert", { ...loc, name: name.trim() });
      // Keep item references in step with the rename.
      for (const item of get().data.collection_items.filter(
        (i) => i.storage_location === oldName,
      )) {
        get().updateItem(item.id, { storage_location: name.trim() });
      }
    },

    deleteStorageLocation: (id) => {
      mutate("storage_locations", "delete", { id });
    },

    loadSampleData: () => {
      // Imported lazily to keep seed data out of the main bundle.
      void import("../seed").then(({ buildSampleData }) => {
        const sample = buildSampleData(get().user?.id ?? null);
        const state = get();
        for (const table of TABLE_NAMES) {
          const existing = new Set(
            (state.data[table] as Array<{ id: string }>).map((r) => r.id),
          );
          for (const row of sample[table] as Array<{ id: string }>) {
            if (!existing.has(row.id)) mutate(table, "upsert", row);
          }
        }
      });
    },

    removeSampleData: () => {
      const data = get().data;
      for (const table of TABLE_NAMES) {
        for (const row of data[table] as Array<{
          id: string;
          is_sample?: boolean;
        }>) {
          if (row.is_sample) mutate(table, "delete", { id: row.id });
        }
      }
    },

    importData: (incoming, mode) => {
      let added = 0;
      let updated = 0;
      if (mode === "replace") {
        const current = get().data;
        for (const table of TABLE_NAMES) {
          for (const row of current[table] as Array<{ id: string }>) {
            mutate(table, "delete", { id: row.id });
          }
        }
      }
      const state = get();
      for (const table of TABLE_NAMES) {
        const existing = new Set(
          (state.data[table] as Array<{ id: string }>).map((r) => r.id),
        );
        for (const row of incoming[table] as Array<{ id: string }>) {
          const userStamped = {
            ...row,
            user_id: get().user?.id ?? null,
          };
          if (existing.has(row.id)) {
            updated++;
          } else {
            added++;
          }
          mutate(table, "upsert", userStamped);
        }
      }
      return { added, updated };
    },

    signOut: async () => {
      const supabase = getSupabase();
      if (supabase) await supabase.auth.signOut();
      set({ user: null });
    },
  };
});
