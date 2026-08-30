import type {
  CollectionItem,
  Valuation,
  VaultData,
  Vehicle,
  VehicleImage,
  VehicleWithOwnership,
  WishlistItem,
} from "../types";

/** Vehicles that are alive (not soft-deleted). */
export function liveVehicles(data: VaultData): Vehicle[] {
  return data.vehicles.filter((v) => !v.deleted_at);
}

export function activeWishlist(data: VaultData): WishlistItem[] {
  return data.wishlist_items.filter((w) => !w.acquired_at);
}

export function valuationsFor(data: VaultData, vehicleId: string): Valuation[] {
  return data.valuations
    .filter((v) => v.vehicle_id === vehicleId)
    .sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));
}

export function imagesFor(data: VaultData, vehicleId: string): VehicleImage[] {
  return data.vehicle_images
    .filter((i) => i.vehicle_id === vehicleId)
    .sort((a, b) => a.sort_order - b.sort_order);
}

export function itemsFor(data: VaultData, vehicleId: string): CollectionItem[] {
  return data.collection_items
    .filter((i) => i.vehicle_id === vehicleId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function ownershipFor(
  data: VaultData,
  vehicle: Vehicle,
): VehicleWithOwnership {
  const items = itemsFor(data, vehicle.id);
  const history = valuationsFor(data, vehicle.id);
  const images = imagesFor(data, vehicle.id);
  const latest = history[history.length - 1] ?? null;
  const previous = history[history.length - 2] ?? null;
  return {
    vehicle,
    items,
    quantity: items.length,
    cardedCount: items.filter((i) => i.carded_or_loose === "carded").length,
    looseCount: items.filter((i) => i.carded_or_loose === "loose").length,
    primaryImage: images.find((i) => i.is_primary) ?? images[0] ?? null,
    wishlisted: data.wishlist_items.some(
      (w) => w.vehicle_id === vehicle.id && !w.acquired_at,
    ),
    totalPaid: items.reduce((sum, i) => sum + (i.purchase_price ?? 0), 0),
    latestValue: latest?.value ?? vehicle.current_value,
    previousValue: previous?.value ?? null,
  };
}

/** All live vehicles with ownership info joined. */
export function collection(data: VaultData): VehicleWithOwnership[] {
  return liveVehicles(data).map((v) => ownershipFor(data, v));
}

/** Only vehicles the user actually owns copies of. */
export function ownedCollection(data: VaultData): VehicleWithOwnership[] {
  return collection(data).filter((c) => c.quantity > 0);
}

export interface DashboardStats {
  uniqueOwned: number;
  totalCars: number;
  estimatedValue: number;
  totalSpent: number;
  gain: number;
  wishlistCount: number;
  duplicates: VehicleWithOwnership[];
  recentlyAdded: VehicleWithOwnership[];
  valueChanges: VehicleWithOwnership[];
}

export function dashboardStats(data: VaultData): DashboardStats {
  const owned = ownedCollection(data);
  const estimatedValue = owned.reduce(
    (sum, c) => sum + (c.latestValue ?? 0) * c.quantity,
    0,
  );
  const totalSpent = owned.reduce((sum, c) => sum + c.totalPaid, 0);
  const duplicates = owned
    .filter((c) => c.quantity > 1)
    .sort((a, b) => b.quantity - a.quantity);
  const recentlyAdded = [...owned]
    .sort((a, b) => {
      const aLast = a.items[a.items.length - 1]?.created_at ?? a.vehicle.created_at;
      const bLast = b.items[b.items.length - 1]?.created_at ?? b.vehicle.created_at;
      return bLast.localeCompare(aLast);
    })
    .slice(0, 8);
  const valueChanges = owned
    .filter(
      (c) =>
        c.latestValue !== null &&
        c.previousValue !== null &&
        c.latestValue !== c.previousValue,
    )
    .sort(
      (a, b) =>
        Math.abs((b.latestValue ?? 0) - (b.previousValue ?? 0)) -
        Math.abs((a.latestValue ?? 0) - (a.previousValue ?? 0)),
    )
    .slice(0, 6);
  return {
    uniqueOwned: owned.length,
    totalCars: owned.reduce((sum, c) => sum + c.quantity, 0),
    estimatedValue,
    totalSpent,
    gain: estimatedValue - totalSpent,
    wishlistCount: activeWishlist(data).length,
    duplicates,
    recentlyAdded,
    valueChanges,
  };
}

// --- filtering & sorting ---------------------------------------------------

export interface CollectionFilters {
  year: number | null;
  series: string | null;
  manufacturer: string | null;
  colour: string | null;
  category: string | null;
  carded: boolean;
  loose: boolean;
  treasureHunt: boolean;
  superTreasureHunt: boolean;
  premium: boolean;
  mainline: boolean;
  chase: boolean;
  zamac: boolean;
  rlc: boolean;
  error: boolean;
  custom: boolean;
  duplicatesOnly: boolean;
  purchaseYear: number | null;
  storageLocation: string | null;
}

export const EMPTY_FILTERS: CollectionFilters = {
  year: null,
  series: null,
  manufacturer: null,
  colour: null,
  category: null,
  carded: false,
  loose: false,
  treasureHunt: false,
  superTreasureHunt: false,
  premium: false,
  mainline: false,
  chase: false,
  zamac: false,
  rlc: false,
  error: false,
  custom: false,
  duplicatesOnly: false,
  purchaseYear: null,
  storageLocation: null,
};

export function countActiveFilters(f: CollectionFilters): number {
  return Object.entries(f).filter(([, v]) =>
    typeof v === "boolean" ? v : v !== null,
  ).length;
}

export function applyFilters(
  cars: VehicleWithOwnership[],
  f: CollectionFilters,
): VehicleWithOwnership[] {
  return cars.filter((c) => {
    const v = c.vehicle;
    if (f.year !== null && v.release_year !== f.year) return false;
    if (f.series !== null && v.series_name !== f.series) return false;
    if (f.manufacturer !== null && v.manufacturer !== f.manufacturer)
      return false;
    if (f.colour !== null && v.colour !== f.colour) return false;
    if (f.category !== null && v.category !== f.category) return false;
    if (f.carded && c.cardedCount === 0) return false;
    if (f.loose && c.looseCount === 0) return false;
    if (f.treasureHunt && !v.is_treasure_hunt) return false;
    if (f.superTreasureHunt && !v.is_super_treasure_hunt) return false;
    if (f.premium && !v.is_premium) return false;
    if (f.mainline && !v.is_mainline) return false;
    if (f.chase && !v.is_chase) return false;
    if (f.zamac && !v.is_zamac) return false;
    if (f.rlc && !v.is_rlc) return false;
    if (f.error && !v.is_error) return false;
    if (f.custom && !v.is_custom) return false;
    if (f.duplicatesOnly && c.quantity < 2) return false;
    if (f.purchaseYear !== null) {
      const has = c.items.some(
        (i) =>
          i.purchase_date &&
          Number.parseInt(i.purchase_date.slice(0, 4), 10) === f.purchaseYear,
      );
      if (!has) return false;
    }
    if (f.storageLocation !== null) {
      const has = c.items.some((i) => i.storage_location === f.storageLocation);
      if (!has) return false;
    }
    return true;
  });
}

export type SortKey =
  | "recent"
  | "alpha"
  | "year_new"
  | "year_old"
  | "value_high"
  | "value_low"
  | "gain_high"
  | "gain_low"
  | "duplicates"
  | "purchase_price";

export const SORT_LABELS: Record<SortKey, string> = {
  recent: "Recently added",
  alpha: "A → Z",
  year_new: "Year (newest)",
  year_old: "Year (oldest)",
  value_high: "Highest value",
  value_low: "Lowest value",
  gain_high: "Biggest gain",
  gain_low: "Biggest drop",
  duplicates: "Most duplicates",
  purchase_price: "Purchase price",
};

function changeOf(c: VehicleWithOwnership): number {
  if (c.latestValue === null || c.previousValue === null) return 0;
  return c.latestValue - c.previousValue;
}

export function applySort(
  cars: VehicleWithOwnership[],
  sort: SortKey,
): VehicleWithOwnership[] {
  const arr = [...cars];
  switch (sort) {
    case "recent":
      return arr.sort((a, b) =>
        b.vehicle.created_at.localeCompare(a.vehicle.created_at),
      );
    case "alpha":
      return arr.sort((a, b) =>
        a.vehicle.model_name.localeCompare(b.vehicle.model_name),
      );
    case "year_new":
      return arr.sort(
        (a, b) => (b.vehicle.release_year ?? 0) - (a.vehicle.release_year ?? 0),
      );
    case "year_old":
      return arr.sort(
        (a, b) =>
          (a.vehicle.release_year ?? 9999) - (b.vehicle.release_year ?? 9999),
      );
    case "value_high":
      return arr.sort((a, b) => (b.latestValue ?? -1) - (a.latestValue ?? -1));
    case "value_low":
      return arr.sort(
        (a, b) => (a.latestValue ?? Infinity) - (b.latestValue ?? Infinity),
      );
    case "gain_high":
      return arr.sort((a, b) => changeOf(b) - changeOf(a));
    case "gain_low":
      return arr.sort((a, b) => changeOf(a) - changeOf(b));
    case "duplicates":
      return arr.sort((a, b) => b.quantity - a.quantity);
    case "purchase_price":
      return arr.sort((a, b) => b.totalPaid - a.totalPaid);
  }
}

/** Distinct values for filter dropdowns. */
export function distinctValues(cars: VehicleWithOwnership[]) {
  const years = new Set<number>();
  const series = new Set<string>();
  const manufacturers = new Set<string>();
  const colours = new Set<string>();
  const categories = new Set<string>();
  const purchaseYears = new Set<number>();
  const storageLocations = new Set<string>();
  for (const c of cars) {
    const v = c.vehicle;
    if (v.release_year) years.add(v.release_year);
    if (v.series_name) series.add(v.series_name);
    if (v.manufacturer) manufacturers.add(v.manufacturer);
    if (v.colour) colours.add(v.colour);
    if (v.category) categories.add(v.category);
    for (const i of c.items) {
      if (i.purchase_date) {
        purchaseYears.add(Number.parseInt(i.purchase_date.slice(0, 4), 10));
      }
      if (i.storage_location) storageLocations.add(i.storage_location);
    }
  }
  const sortStr = (s: Set<string>) => [...s].sort((a, b) => a.localeCompare(b));
  return {
    years: [...years].sort((a, b) => b - a),
    series: sortStr(series),
    manufacturers: sortStr(manufacturers),
    colours: sortStr(colours),
    categories: sortStr(categories),
    purchaseYears: [...purchaseYears].sort((a, b) => b - a),
    storageLocations: sortStr(storageLocations),
  };
}
