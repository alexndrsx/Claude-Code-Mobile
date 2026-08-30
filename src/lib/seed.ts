import type {
  CollectionItem,
  Valuation,
  VaultData,
  Vehicle,
  WishlistItem,
} from "./types";

/**
 * Sample data for trying the app out. Every row is flagged `is_sample: true`
 * and uses a fixed UUID prefix, so "Remove sample data" in Settings can wipe
 * it cleanly before real use. No copyrighted imagery is bundled — cards show
 * the built-in placeholder until the user adds their own photos.
 */

const sid = (n: number) =>
  `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;

// Vehicle ids 1-15, item ids 100+, valuation ids 300+, wishlist ids 500+
const daysAgo = (d: number) =>
  new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();

interface SeedVehicle {
  n: number;
  model: string;
  mfr: string;
  year: number;
  series: string;
  colour: string;
  collector?: string;
  mainlineNo?: string;
  category: string;
  flags?: Partial<Vehicle>;
  values?: Array<[number, number]>; // [daysAgo, value]
  copies: Array<{
    carded: boolean;
    price?: number;
    where?: string;
    storage?: string;
    date?: number; // days ago
    notes?: string;
  }>;
}

const SEED: SeedVehicle[] = [
  {
    n: 1,
    model: "Nissan Skyline GT-R (R32)",
    mfr: "Nissan",
    year: 2024,
    series: "HW Turbo",
    colour: "Blue",
    collector: "084",
    mainlineNo: "84/250",
    category: "JDM",
    flags: { is_mainline: true },
    values: [[220, 8], [90, 12], [14, 18]],
    copies: [
      { carded: true, price: 3.5, where: "Kmart", storage: "Display Cabinet", date: 210 },
      { carded: true, price: 4, where: "Woolworths", storage: "Box A", date: 60 },
    ],
  },
  {
    n: 2,
    model: "Nissan Skyline GT-R (R34)",
    mfr: "Nissan",
    year: 2025,
    series: "Fast & Furious",
    colour: "Silver",
    category: "JDM",
    flags: { is_premium: true },
    values: [[150, 20], [30, 35]],
    copies: [
      { carded: true, price: 12, where: "Big W", storage: "Display Cabinet", date: 140 },
    ],
  },
  {
    n: 3,
    model: "Toyota Supra (A80)",
    mfr: "Toyota",
    year: 2023,
    series: "HW J-Imports",
    colour: "Orange",
    collector: "112",
    category: "JDM",
    flags: { is_mainline: true },
    values: [[300, 5], [100, 9]],
    copies: [
      { carded: true, price: 3, where: "Target", storage: "Box A", date: 290 },
      { carded: false, price: 2, where: "Swap meet", storage: "Bedroom Shelf", date: 180 },
      { carded: true, price: 3.5, where: "Kmart", storage: "Box A", date: 90, notes: "Damaged blister corner" },
    ],
  },
  {
    n: 4,
    model: "Mazda RX-7 (FD)",
    mfr: "Mazda",
    year: 2024,
    series: "HW Speed Graphics",
    colour: "White",
    collector: "156",
    category: "JDM",
    flags: { is_mainline: true, is_treasure_hunt: true },
    values: [[180, 15], [20, 25]],
    copies: [
      { carded: true, price: 4, where: "Coles", storage: "Display Cabinet", date: 170, notes: "Treasure Hunt find!" },
    ],
  },
  {
    n: 5,
    model: "Ford Mustang GT",
    mfr: "Ford",
    year: 2022,
    series: "Muscle Mania",
    colour: "Red",
    collector: "201",
    mainlineNo: "201/250",
    category: "Muscle",
    flags: { is_mainline: true },
    values: [[400, 3], [60, 4]],
    copies: [
      { carded: false, price: 2.5, where: "Garage sale", storage: "Garage Tub 3", date: 380 },
    ],
  },
  {
    n: 6,
    model: "Porsche 911 GT3 RS",
    mfr: "Porsche",
    year: 2025,
    series: "Car Culture: Deutschland Design",
    colour: "Green",
    category: "Euro",
    flags: { is_premium: true },
    values: [[120, 14], [10, 16]],
    copies: [
      { carded: true, price: 13, where: "Hobby shop", storage: "Display Cabinet", date: 110 },
    ],
  },
  {
    n: 7,
    model: "Honda Civic EG6",
    mfr: "Honda",
    year: 2023,
    series: "HW J-Imports",
    colour: "Yellow",
    collector: "090",
    category: "JDM",
    flags: { is_mainline: true },
    values: [[250, 4], [40, 7]],
    copies: [
      { carded: true, price: 3, where: "Kmart", storage: "Box B", date: 240 },
    ],
  },
  {
    n: 8,
    model: "Datsun 510",
    mfr: "Datsun",
    year: 2024,
    series: "HW Vintage",
    colour: "Gold",
    collector: "045",
    category: "JDM",
    flags: { is_mainline: true, is_zamac: true },
    values: [[200, 6], [50, 10]],
    copies: [
      { carded: true, price: 4, where: "Walmart (US trip)", storage: "Box A", date: 190 },
    ],
  },
  {
    n: 9,
    model: "McLaren F1",
    mfr: "McLaren",
    year: 2025,
    series: "HW Exotics",
    colour: "Papaya Orange",
    collector: "007",
    mainlineNo: "7/250",
    category: "Exotic",
    flags: { is_mainline: true, is_super_treasure_hunt: true },
    values: [[100, 40], [7, 65]],
    copies: [
      { carded: true, price: 4, where: "Coles", storage: "Display Cabinet", date: 95, notes: "STH — spectraflame, real riders" },
    ],
  },
  {
    n: 10,
    model: "Lamborghini Countach LP5000",
    mfr: "Lamborghini",
    year: 2023,
    series: "HW Exotics",
    colour: "White",
    collector: "178",
    category: "Exotic",
    flags: { is_mainline: true },
    values: [[300, 4], [90, 6]],
    copies: [
      { carded: true, price: 3.5, where: "Target", storage: "Box B", date: 280 },
    ],
  },
  {
    n: 11,
    model: "Toyota AE86 Sprinter Trueno",
    mfr: "Toyota",
    year: 2024,
    series: "HW J-Imports",
    colour: "White/Black",
    collector: "132",
    category: "JDM",
    flags: { is_mainline: true },
    values: [[160, 8], [30, 14]],
    copies: [
      { carded: true, price: 3.5, where: "Kmart", storage: "Display Cabinet", date: 150 },
    ],
  },
  {
    n: 12,
    model: "Volkswagen Golf MK7 GTI",
    mfr: "Volkswagen",
    year: 2022,
    series: "HW Hatchbacks",
    colour: "Grey",
    category: "Euro",
    flags: { is_mainline: true },
    values: [[350, 3]],
    copies: [
      { carded: false, price: 1.5, where: "Swap meet", storage: "Garage Tub 3", date: 340 },
    ],
  },
  {
    n: 13,
    model: "Chevrolet Camaro ZL1",
    mfr: "Chevrolet",
    year: 2024,
    series: "Then and Now",
    colour: "Black",
    collector: "223",
    category: "Muscle",
    flags: { is_mainline: true },
    values: [[130, 4], [25, 3]],
    copies: [
      { carded: true, price: 3.5, where: "Big W", storage: "Box B", date: 120 },
    ],
  },
  {
    n: 14,
    model: "Nissan Silvia S15",
    mfr: "Nissan",
    year: 2025,
    series: "HW Modified",
    colour: "Purple",
    collector: "061",
    category: "JDM",
    flags: { is_mainline: true, is_chase: true },
    values: [[80, 12], [12, 20]],
    copies: [
      { carded: true, price: 4, where: "Woolworths", storage: "Display Cabinet", date: 70 },
    ],
  },
  {
    n: 15,
    model: "Ford GT40 Mk II",
    mfr: "Ford",
    year: 2023,
    series: "Car Culture: Race Day",
    colour: "Blue/Orange",
    category: "Race",
    flags: { is_premium: true },
    values: [[260, 15], [110, 13], [20, 18]],
    copies: [
      { carded: true, price: 12.5, where: "Hobby shop", storage: "Display Cabinet", date: 250 },
    ],
  },
];

const WISHLIST_SEED: Array<{
  n: number;
  model: string;
  year: number | null;
  series: string | null;
  variation: string | null;
  target: number | null;
  priority: WishlistItem["priority"];
  notes?: string;
}> = [
  {
    n: 1,
    model: "Nissan Skyline GT-R (R33)",
    year: 2025,
    series: "HW Turbo",
    variation: "Midnight Purple",
    target: 10,
    priority: "high",
    notes: "Completes the Skyline trio",
  },
  {
    n: 2,
    model: "Toyota Supra (A80) — Super Treasure Hunt",
    year: 2024,
    series: "HW J-Imports",
    variation: "Spectraflame red",
    target: 80,
    priority: "grail",
  },
  {
    n: 3,
    model: "Honda NSX Type R",
    year: 2024,
    series: "Car Culture: Japan Historics",
    variation: "Championship White",
    target: 15,
    priority: "medium",
  },
  {
    n: 4,
    model: "Subaru WRX STI",
    year: 2023,
    series: "HW Rally",
    variation: "World Rally Blue",
    target: 6,
    priority: "low",
  },
];

export function buildSampleData(userId: string | null): VaultData {
  const vehicles: Vehicle[] = [];
  const collection_items: CollectionItem[] = [];
  const valuations: Valuation[] = [];
  let itemN = 100;
  let valN = 300;

  for (const s of SEED) {
    const created = daysAgo(Math.max(...s.copies.map((c) => c.date ?? 30)));
    vehicles.push({
      id: sid(s.n),
      user_id: userId,
      model_name: s.model,
      manufacturer: s.mfr,
      casting_name: s.model,
      release_year: s.year,
      series_name: s.series,
      collector_number: s.collector ?? null,
      series_number: null,
      mainline_number: s.mainlineNo ?? null,
      colour: s.colour,
      wheel_type: null,
      base_variation: null,
      country: "Malaysia",
      category: s.category,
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
      current_value: s.values?.length
        ? s.values[s.values.length - 1][1]
        : null,
      is_sample: true,
      deleted_at: null,
      created_at: created,
      updated_at: created,
      ...s.flags,
    });
    for (const copy of s.copies) {
      const ts = daysAgo(copy.date ?? 30);
      collection_items.push({
        id: sid(itemN++),
        user_id: userId,
        vehicle_id: sid(s.n),
        carded_or_loose: copy.carded ? "carded" : "loose",
        condition: null,
        card_condition: copy.carded ? "Good" : null,
        purchase_price: copy.price ?? null,
        purchase_date: ts.slice(0, 10),
        purchase_location: copy.where ?? null,
        storage_location: copy.storage ?? null,
        notes: copy.notes ?? null,
        is_sample: true,
        created_at: ts,
        updated_at: ts,
      });
    }
    for (const [d, value] of s.values ?? []) {
      valuations.push({
        id: sid(valN++),
        user_id: userId,
        vehicle_id: sid(s.n),
        value,
        currency: "AUD",
        source: "manual",
        recorded_at: daysAgo(d),
      });
    }
  }

  const wishlist_items: WishlistItem[] = WISHLIST_SEED.map((w) => ({
    id: sid(500 + w.n),
    user_id: userId,
    vehicle_id: null,
    model_name: w.model,
    release_year: w.year,
    series_name: w.series,
    desired_variation: w.variation,
    target_price: w.target,
    priority: w.priority,
    notes: w.notes ?? null,
    is_sample: true,
    acquired_at: null,
    created_at: daysAgo(40 - w.n),
    updated_at: daysAgo(40 - w.n),
  }));

  const storage_locations = [
    "Display Cabinet",
    "Box A",
    "Box B",
    "Bedroom Shelf",
    "Garage Tub 3",
  ].map((name, i) => ({
    id: sid(600 + i),
    user_id: userId,
    name,
    created_at: daysAgo(400),
  }));

  return {
    vehicles,
    collection_items,
    vehicle_images: [],
    valuations,
    wishlist_items,
    storage_locations,
  };
}
