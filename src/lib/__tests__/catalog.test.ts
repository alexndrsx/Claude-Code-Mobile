import { describe, expect, it } from "vitest";
import {
  enrichFromCatalog,
  releaseToIdentified,
  searchCatalog,
} from "../catalog";
import type { IdentifiedCard } from "../identify";

describe("searchCatalog", () => {
  it("finds the verified Silvia release for a scanned name", async () => {
    const matches = await searchCatalog("NISSAN SILVIA (S13)");
    expect(matches.length).toBeGreaterThan(0);
    const verified = matches.find((m) => m.source === "verified");
    expect(verified?.series).toBe("HW Speed Graphics");
    expect(verified?.mainline_number).toBe("111/250");
  });

  it("matches chassis-code shorthand", async () => {
    const matches = await searchCatalog("skyline r32");
    expect(matches.some((m) => m.name.includes("BNR32"))).toBe(true);
  });

  it("returns nothing for short or nonsense queries", async () => {
    expect(await searchCatalog("ab")).toHaveLength(0);
    expect(await searchCatalog("zonda quintillion")).toHaveLength(0);
  });
});

describe("releaseToIdentified", () => {
  it("maps a full release with the mainline flag", async () => {
    const [silvia] = await searchCatalog("silvia s13 2020");
    const id = releaseToIdentified(silvia);
    expect(id.model_name).toBe("Nissan Silvia (S13)");
    expect(id.release_year).toBe(2020);
    expect(id.series_number).toBe("7/10");
    expect(id.flags.is_mainline).toBe(true);
  });
});

describe("enrichFromCatalog", () => {
  it("fills the gaps of a scan that matched one release", async () => {
    const scan: IdentifiedCard = {
      model_name: "NISSAN SILVIA (S13)",
      manufacturer: "Nissan",
      release_year: 2020,
      series_name: "HW Speed Graphics",
      collector_number: null,
      series_number: null,
      mainline_number: null,
      colour: null,
      category: null,
      flags: {},
      confidence: "medium",
    };
    const enriched = await enrichFromCatalog(scan);
    expect(enriched.series_number).toBe("7/10");
    expect(enriched.mainline_number).toBe("111/250");
    expect(enriched.colour).toBe("Grey");
    // scanned values are never overwritten
    expect(enriched.model_name).toBe("NISSAN SILVIA (S13)");
  });

  it("does not enrich when the year disagrees", async () => {
    const scan: IdentifiedCard = {
      model_name: "Nissan Silvia (S13)",
      manufacturer: null,
      release_year: 2023,
      series_name: "HW Speed Graphics",
      collector_number: null,
      series_number: null,
      mainline_number: null,
      colour: null,
      category: null,
      flags: {},
      confidence: "medium",
    };
    const enriched = await enrichFromCatalog(scan);
    expect(enriched.mainline_number).toBeNull();
  });

  it("passes through scans with no model name", async () => {
    const scan: IdentifiedCard = {
      model_name: null,
      manufacturer: null,
      release_year: null,
      series_name: null,
      collector_number: null,
      series_number: null,
      mainline_number: null,
      colour: null,
      category: null,
      flags: {},
      confidence: "low",
    };
    expect(await enrichFromCatalog(scan)).toEqual(scan);
  });
});
