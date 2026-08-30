import { beforeEach, describe, expect, it } from "vitest";
import { useVault } from "../store/vault";
import { EMPTY_DATA } from "../types";
import { activeWishlist, ownershipFor, valuationsFor } from "../store/selectors";

/**
 * Store behaviour tests. IndexedDB and Supabase are absent in jsdom, so the
 * store runs purely in memory here — exactly the mutation logic we want to
 * verify (add/edit/delete, duplicates, wishlist acquisition, valuations).
 */

beforeEach(() => {
  useVault.setState({ data: EMPTY_DATA, hydrated: true });
});

describe("vehicle CRUD", () => {
  it("adds a vehicle with defaults", () => {
    const v = useVault.getState().addVehicle({ model_name: "Test Car" });
    expect(v.id).toBeTruthy();
    expect(useVault.getState().data.vehicles).toHaveLength(1);
    expect(v.is_treasure_hunt).toBe(false);
  });

  it("updates a vehicle", () => {
    const v = useVault.getState().addVehicle({ model_name: "Test Car" });
    useVault.getState().updateVehicle(v.id, { colour: "Red" });
    expect(useVault.getState().data.vehicles[0].colour).toBe("Red");
  });

  it("soft-deletes and restores", () => {
    const v = useVault.getState().addVehicle({ model_name: "Test Car" });
    useVault.getState().softDeleteVehicle(v.id);
    expect(useVault.getState().data.vehicles[0].deleted_at).not.toBeNull();
    useVault.getState().restoreVehicle(v.id);
    expect(useVault.getState().data.vehicles[0].deleted_at).toBeNull();
  });
});

describe("copies / duplicates", () => {
  it("supports multiple copies with different details", () => {
    const s = useVault.getState();
    const v = s.addVehicle({ model_name: "Supra" });
    s.addItem(v.id, { carded_or_loose: "carded" });
    s.addItem(v.id, { carded_or_loose: "loose", notes: "damaged blister" });
    const own = ownershipFor(useVault.getState().data, v);
    expect(own.quantity).toBe(2);
    expect(own.cardedCount).toBe(1);
    expect(own.looseCount).toBe(1);
  });

  it("deletes a single copy", () => {
    const s = useVault.getState();
    const v = s.addVehicle({ model_name: "Supra" });
    const item = s.addItem(v.id);
    s.addItem(v.id);
    s.deleteItem(item.id);
    expect(useVault.getState().data.collection_items).toHaveLength(1);
  });
});

describe("valuations", () => {
  it("appends history instead of overwriting", () => {
    const s = useVault.getState();
    const v = s.addVehicle({ model_name: "R34" });
    s.setValuation(v.id, 10);
    s.setValuation(v.id, 14);
    s.setValuation(v.id, 22);
    const history = valuationsFor(useVault.getState().data, v.id);
    expect(history.map((h) => h.value)).toEqual([10, 14, 22]);
    expect(
      useVault.getState().data.vehicles.find((x) => x.id === v.id)
        ?.current_value,
    ).toBe(22);
  });
});

describe("wishlist", () => {
  it("marks a wish as acquired, creating the vehicle and a copy", () => {
    const s = useVault.getState();
    const wish = s.addWishlistItem({
      model_name: "NSX Type R",
      release_year: 2024,
      priority: "high",
    });
    const vehicle = s.markAcquired(wish.id, {
      purchase_price: 15,
      carded_or_loose: "carded",
    });
    expect(vehicle).not.toBeNull();
    const data = useVault.getState().data;
    expect(activeWishlist(data)).toHaveLength(0);
    const own = ownershipFor(data, vehicle!);
    expect(own.quantity).toBe(1);
    expect(own.items[0].purchase_price).toBe(15);
    // history retained, linked to the created vehicle
    expect(data.wishlist_items[0].vehicle_id).toBe(vehicle!.id);
  });

  it("moves an owned vehicle to the wishlist", () => {
    const s = useVault.getState();
    const v = s.addVehicle({ model_name: "Countach" });
    s.addItem(v.id);
    s.moveVehicleToWishlist(v.id);
    const data = useVault.getState().data;
    expect(activeWishlist(data)).toHaveLength(1);
    expect(data.collection_items).toHaveLength(0);
  });
});

describe("import", () => {
  it("merges without clobbering existing entries", () => {
    const s = useVault.getState();
    s.addVehicle({ model_name: "Existing" });
    const incoming = {
      ...EMPTY_DATA,
      vehicles: [
        {
          ...useVault.getState().data.vehicles[0],
          id: "33333333-0000-4000-8000-000000000003",
          model_name: "Imported",
        },
      ],
    };
    const result = useVault.getState().importData(incoming, "merge");
    expect(result.added).toBe(1);
    expect(useVault.getState().data.vehicles).toHaveLength(2);
  });

  it("replace mode clears existing data first", () => {
    const s = useVault.getState();
    s.addVehicle({ model_name: "Old" });
    const incoming = {
      ...EMPTY_DATA,
      vehicles: [
        {
          ...useVault.getState().data.vehicles[0],
          id: "44444444-0000-4000-8000-000000000004",
          model_name: "New",
        },
      ],
    };
    useVault.getState().importData(incoming, "replace");
    const vehicles = useVault.getState().data.vehicles;
    expect(vehicles).toHaveLength(1);
    expect(vehicles[0].model_name).toBe("New");
  });
});

describe("sample data", () => {
  it("loads and removes cleanly", async () => {
    useVault.getState().loadSampleData();
    // loadSampleData imports the seed module lazily
    await new Promise((r) => setTimeout(r, 50));
    expect(useVault.getState().data.vehicles.length).toBeGreaterThan(0);
    useVault.getState().removeSampleData();
    expect(useVault.getState().data.vehicles).toHaveLength(0);
    expect(useVault.getState().data.wishlist_items).toHaveLength(0);
  });
});
