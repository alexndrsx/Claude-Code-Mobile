/**
 * Domain types. The core separation:
 *  - Vehicle       = a distinct Hot Wheels release/variation
 *  - CollectionItem = a physical copy of a vehicle that the user owns
 * Everything else hangs off a vehicle.
 */

export type CardedOrLoose = "carded" | "loose";

export type WishlistPriority = "low" | "medium" | "high" | "grail";

export const SPECIAL_FLAGS = [
  "is_mainline",
  "is_premium",
  "is_treasure_hunt",
  "is_super_treasure_hunt",
  "is_chase",
  "is_zamac",
  "is_rlc",
  "is_error",
  "is_custom",
] as const;

export type SpecialFlag = (typeof SPECIAL_FLAGS)[number];

export const FLAG_LABELS: Record<SpecialFlag, string> = {
  is_mainline: "Mainline",
  is_premium: "Premium",
  is_treasure_hunt: "Treasure Hunt",
  is_super_treasure_hunt: "Super TH",
  is_chase: "Chase",
  is_zamac: "Zamac",
  is_rlc: "RLC",
  is_error: "Error",
  is_custom: "Custom",
};

export interface Vehicle {
  id: string;
  user_id: string | null;
  model_name: string;
  manufacturer: string | null;
  casting_name: string | null;
  release_year: number | null;
  series_name: string | null;
  collector_number: string | null;
  series_number: string | null; // e.g. "4/10"
  mainline_number: string | null; // e.g. "184/250"
  colour: string | null;
  wheel_type: string | null;
  base_variation: string | null;
  country: string | null;
  category: string | null;
  is_mainline: boolean;
  is_premium: boolean;
  is_treasure_hunt: boolean;
  is_super_treasure_hunt: boolean;
  is_chase: boolean;
  is_zamac: boolean;
  is_rlc: boolean;
  is_error: boolean;
  is_custom: boolean;
  notes: string | null;
  /** Latest estimated value, denormalised from valuations for fast lists. */
  current_value: number | null;
  is_sample: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CollectionItem {
  id: string;
  user_id: string | null;
  vehicle_id: string;
  carded_or_loose: CardedOrLoose;
  condition: string | null;
  card_condition: string | null;
  purchase_price: number | null;
  purchase_date: string | null; // ISO date
  purchase_location: string | null;
  storage_location: string | null;
  notes: string | null;
  is_sample: boolean;
  created_at: string;
  updated_at: string;
}

export interface VehicleImage {
  id: string;
  user_id: string | null;
  vehicle_id: string;
  /** Path within the Supabase storage bucket, null while local-only. */
  storage_path: string | null;
  /** Public/remote URL once uploaded. */
  image_url: string | null;
  /** Key of the compressed blob in IndexedDB (offline cache / pending upload). */
  local_blob_key: string | null;
  sort_order: number;
  is_primary: boolean;
  is_sample: boolean;
  created_at: string;
}

export interface Valuation {
  id: string;
  user_id: string | null;
  vehicle_id: string;
  value: number;
  currency: string;
  source: string; // e.g. "manual"
  recorded_at: string;
}

export interface WishlistItem {
  id: string;
  user_id: string | null;
  /** Link to a vehicle entry when one exists; wishlist can also be free-standing. */
  vehicle_id: string | null;
  model_name: string;
  release_year: number | null;
  series_name: string | null;
  desired_variation: string | null;
  target_price: number | null;
  priority: WishlistPriority;
  notes: string | null;
  is_sample: boolean;
  acquired_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StorageLocation {
  id: string;
  user_id: string | null;
  name: string;
  created_at: string;
}

/** Everything the app persists, as plain arrays (the local snapshot shape). */
export interface VaultData {
  vehicles: Vehicle[];
  collection_items: CollectionItem[];
  vehicle_images: VehicleImage[];
  valuations: Valuation[];
  wishlist_items: WishlistItem[];
  storage_locations: StorageLocation[];
}

export const EMPTY_DATA: VaultData = {
  vehicles: [],
  collection_items: [],
  vehicle_images: [],
  valuations: [],
  wishlist_items: [],
  storage_locations: [],
};

export type TableName = keyof VaultData;

export const TABLE_NAMES: TableName[] = [
  "vehicles",
  "collection_items",
  "vehicle_images",
  "valuations",
  "wishlist_items",
  "storage_locations",
];

/** A vehicle joined with ownership info, used across list screens. */
export interface VehicleWithOwnership {
  vehicle: Vehicle;
  items: CollectionItem[];
  quantity: number;
  cardedCount: number;
  looseCount: number;
  primaryImage: VehicleImage | null;
  wishlisted: boolean;
  totalPaid: number;
  latestValue: number | null;
  previousValue: number | null;
}
