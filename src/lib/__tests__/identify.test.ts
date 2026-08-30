import { describe, expect, it } from "vitest";
import { sanitizeIdentified } from "../identify";

describe("sanitizeIdentified", () => {
  it("passes through a well-formed result", () => {
    const r = sanitizeIdentified({
      model_name: "Nissan Skyline GT-R (R32)",
      manufacturer: "Nissan",
      release_year: 2024,
      series_name: "HW Turbo",
      collector_number: "084",
      series_number: "4/10",
      mainline_number: "84/250",
      colour: "Blue",
      category: "JDM",
      flags: { is_mainline: true, is_treasure_hunt: true },
      confidence: "high",
    });
    expect(r.model_name).toBe("Nissan Skyline GT-R (R32)");
    expect(r.release_year).toBe(2024);
    expect(r.flags).toEqual({ is_mainline: true, is_treasure_hunt: true });
    expect(r.confidence).toBe("high");
  });

  it("nulls empty and missing fields", () => {
    const r = sanitizeIdentified({ model_name: "  ", flags: {} });
    expect(r.model_name).toBeNull();
    expect(r.manufacturer).toBeNull();
    expect(r.release_year).toBeNull();
    expect(r.flags).toEqual({});
    expect(r.confidence).toBe("medium");
  });

  it("rejects implausible years and coerces string years", () => {
    expect(sanitizeIdentified({ release_year: 1950 }).release_year).toBeNull();
    expect(sanitizeIdentified({ release_year: "2023" }).release_year).toBe(2023);
    expect(sanitizeIdentified({ release_year: "soon" }).release_year).toBeNull();
  });

  it("drops unknown flags and non-true values", () => {
    const r = sanitizeIdentified({
      flags: { is_premium: true, is_chase: "yes", made_up_flag: true },
    });
    expect(r.flags).toEqual({ is_premium: true });
  });

  it("survives garbage input", () => {
    expect(() => sanitizeIdentified(null)).not.toThrow();
    expect(() => sanitizeIdentified("junk")).not.toThrow();
    expect(sanitizeIdentified(null).model_name).toBeNull();
  });

  it("truncates absurdly long strings", () => {
    const r = sanitizeIdentified({ model_name: "x".repeat(5000) });
    expect(r.model_name?.length).toBe(200);
  });
});
