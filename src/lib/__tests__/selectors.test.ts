import { describe, expect, it } from "vitest";
import {
  applyFilters,
  applySort,
  dashboardStats,
  EMPTY_FILTERS,
  ownedCollection,
} from "../store/selectors";
import { buildSampleData } from "../seed";

const sample = buildSampleData(null);
const owned = ownedCollection(sample);

describe("ownedCollection", () => {
  it("joins copies onto vehicles", () => {
    expect(owned).toHaveLength(sample.vehicles.length);
    const supra = owned.find((c) => c.vehicle.model_name.includes("Supra"));
    expect(supra?.quantity).toBe(3);
    expect(supra?.cardedCount).toBe(2);
    expect(supra?.looseCount).toBe(1);
  });

  it("computes latest and previous values from history", () => {
    const r32 = owned.find((c) => c.vehicle.model_name.includes("R32"));
    expect(r32?.latestValue).toBe(18);
    expect(r32?.previousValue).toBe(12);
  });

  it("excludes soft-deleted vehicles", () => {
    const withDeleted = {
      ...sample,
      vehicles: sample.vehicles.map((v, i) =>
        i === 0 ? { ...v, deleted_at: new Date().toISOString() } : v,
      ),
    };
    expect(ownedCollection(withDeleted)).toHaveLength(
      sample.vehicles.length - 1,
    );
  });
});

describe("dashboardStats", () => {
  const stats = dashboardStats(sample);
  it("counts cars including duplicates", () => {
    expect(stats.uniqueOwned).toBe(15);
    expect(stats.totalCars).toBe(sample.collection_items.length);
  });
  it("estimates value using quantity", () => {
    // Supra: value 9 × 3 copies contributes 27
    expect(stats.estimatedValue).toBeGreaterThan(0);
    const supra = owned.find((c) => c.vehicle.model_name.includes("Supra"))!;
    expect((supra.latestValue ?? 0) * supra.quantity).toBe(27);
  });
  it("lists duplicates", () => {
    expect(stats.duplicates.some((d) => d.quantity > 1)).toBe(true);
  });
  it("counts the wishlist", () => {
    expect(stats.wishlistCount).toBe(4);
  });
});

describe("filters", () => {
  it("filters treasure hunts", () => {
    const th = applyFilters(owned, { ...EMPTY_FILTERS, treasureHunt: true });
    expect(th.length).toBeGreaterThan(0);
    expect(th.every((c) => c.vehicle.is_treasure_hunt)).toBe(true);
  });
  it("filters by storage location", () => {
    const boxA = applyFilters(owned, {
      ...EMPTY_FILTERS,
      storageLocation: "Box A",
    });
    expect(boxA.length).toBeGreaterThan(0);
    expect(
      boxA.every((c) =>
        c.items.some((i) => i.storage_location === "Box A"),
      ),
    ).toBe(true);
  });
  it("filters loose cars", () => {
    const loose = applyFilters(owned, { ...EMPTY_FILTERS, loose: true });
    expect(loose.every((c) => c.looseCount > 0)).toBe(true);
    expect(loose.length).toBeGreaterThan(0);
  });
  it("stacks multiple filters", () => {
    const both = applyFilters(owned, {
      ...EMPTY_FILTERS,
      premium: true,
      carded: true,
    });
    expect(
      both.every((c) => c.vehicle.is_premium && c.cardedCount > 0),
    ).toBe(true);
  });
});

describe("sorting", () => {
  it("sorts by value high to low", () => {
    const sorted = applySort(owned, "value_high");
    const values = sorted.map((c) => c.latestValue ?? -1);
    expect(values).toEqual([...values].sort((a, b) => b - a));
  });
  it("sorts alphabetically", () => {
    const sorted = applySort(owned, "alpha");
    expect(sorted[0].vehicle.model_name <= sorted[1].vehicle.model_name).toBe(
      true,
    );
  });
  it("sorts duplicates first", () => {
    const sorted = applySort(owned, "duplicates");
    expect(sorted[0].quantity).toBeGreaterThanOrEqual(sorted[1].quantity);
  });
});
