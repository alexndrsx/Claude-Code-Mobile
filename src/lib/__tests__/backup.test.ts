import { describe, expect, it } from "vitest";
import {
  buildBackup,
  exportCsv,
  findLikelyDuplicates,
  previewCsvImport,
  previewJsonImport,
} from "../backup";
import { buildSampleData } from "../seed";
import { EMPTY_DATA } from "../types";

const sample = buildSampleData(null);

describe("JSON backup", () => {
  it("round-trips through export and import preview", () => {
    const backup = buildBackup(sample);
    const preview = previewJsonImport(
      JSON.parse(JSON.stringify(backup)),
      EMPTY_DATA,
    );
    expect(preview.errors).toHaveLength(0);
    expect(preview.data.vehicles).toHaveLength(sample.vehicles.length);
    expect(preview.data.collection_items).toHaveLength(
      sample.collection_items.length,
    );
    expect(preview.data.valuations).toHaveLength(sample.valuations.length);
  });

  it("rejects garbage", () => {
    expect(previewJsonImport(null, EMPTY_DATA).errors.length).toBeGreaterThan(0);
    expect(previewJsonImport("hi", EMPTY_DATA).errors.length).toBeGreaterThan(0);
    expect(
      previewJsonImport({ nothing: true }, EMPTY_DATA).errors.length,
    ).toBeGreaterThan(0);
  });

  it("skips invalid rows but keeps valid ones", () => {
    const preview = previewJsonImport(
      { data: { ...EMPTY_DATA, vehicles: [sample.vehicles[0], { junk: 1 }] } },
      EMPTY_DATA,
    );
    expect(preview.data.vehicles).toHaveLength(1);
    expect(preview.errors.length).toBeGreaterThan(0);
  });

  it("flags likely duplicates against the existing collection", () => {
    const incoming = {
      ...sample.vehicles[0],
      id: "11111111-0000-4000-8000-000000000001",
    };
    const preview = previewJsonImport(
      { data: { ...EMPTY_DATA, vehicles: [incoming] } },
      sample,
    );
    expect(preview.likelyDuplicates).toHaveLength(1);
  });

  it("treats same-id rows as updates, not duplicates", () => {
    const preview = previewJsonImport(
      { data: { ...EMPTY_DATA, vehicles: [sample.vehicles[0]] } },
      sample,
    );
    expect(preview.likelyDuplicates).toHaveLength(0);
  });
});

describe("CSV export/import", () => {
  it("exports one row per copy", () => {
    const csv = exportCsv(sample);
    const lines = csv.trim().split("\n");
    expect(lines).toHaveLength(1 + sample.collection_items.length);
    expect(lines[0]).toContain("model_name");
  });

  it("round-trips vehicles and copies", () => {
    const csv = exportCsv(sample);
    const preview = previewCsvImport(csv, EMPTY_DATA);
    expect(preview.errors).toHaveLength(0);
    expect(preview.vehicleCount).toBe(sample.vehicles.length);
    expect(preview.copyCount).toBe(sample.collection_items.length);
  });

  it("preserves flags through the round trip", () => {
    const csv = exportCsv(sample);
    const preview = previewCsvImport(csv, EMPTY_DATA);
    const sth = preview.data.vehicles.find((v) =>
      v.model_name.includes("McLaren"),
    );
    expect(sth?.is_super_treasure_hunt).toBe(true);
    expect(sth?.is_mainline).toBe(true);
  });

  it("reports rows missing a model name", () => {
    const preview = previewCsvImport(
      "model_name,colour\n,Red\nSupra,Orange",
      EMPTY_DATA,
    );
    expect(preview.vehicleCount).toBe(1);
    expect(preview.errors.length).toBeGreaterThan(0);
  });
});

describe("findLikelyDuplicates", () => {
  it("matches on normalised name + colour + year", () => {
    const dupes = findLikelyDuplicates(
      [
        {
          ...sample.vehicles[0],
          id: "22222222-0000-4000-8000-000000000002",
          model_name: sample.vehicles[0].model_name.toUpperCase(),
        },
      ],
      sample.vehicles,
    );
    expect(dupes).toHaveLength(1);
  });
});
