import { describe, expect, it } from "vitest";
import { indexTokens, normalizeText, queryTokens } from "../normalize";
import { buildDoc, searchDocs, vehicleSearchText } from "../search";
import { buildSampleData } from "../seed";
import type { Vehicle } from "../types";

const sample = buildSampleData(null);
const docs = sample.vehicles.map((v) => buildDoc(v, vehicleSearchText(v)));

function names(query: string): string[] {
  return searchDocs(docs, query).map((v: Vehicle) => v.model_name);
}

describe("normalizeText", () => {
  it("lowercases and strips punctuation", () => {
    expect(normalizeText("GT-R!")).toBe("gt r");
    expect(normalizeText("  Skyline  (R34) ")).toBe("skyline r34");
    expect(normalizeText("'82 Supra")).toBe("82 supra");
  });
});

describe("indexTokens", () => {
  it("adds squashed variants so GT-R matches GTR", () => {
    const tokens = indexTokens("GT-R");
    expect(tokens).toContain("gt");
    expect(tokens).toContain("r");
    expect(tokens).toContain("gtr");
  });
});

describe("queryTokens", () => {
  it("splits and squashes queries", () => {
    expect(queryTokens("gt-r")).toEqual(["gt", "r", "gtr"]);
  });
});

describe("search", () => {
  it('finds all Skylines for "skyline"', () => {
    const result = names("skyline");
    expect(result.some((n) => n.includes("R32"))).toBe(true);
    expect(result.some((n) => n.includes("R34"))).toBe(true);
  });

  it('finds GT-R models for "gtr"', () => {
    const result = names("gtr");
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((n) => n.includes("GT-R"))).toBe(true);
  });

  it('finds GT-R models for "gt-r" too', () => {
    expect(names("gt-r").length).toBeGreaterThan(0);
  });

  it("is case-insensitive", () => {
    expect(names("SUPRA")).toEqual(names("supra"));
    expect(names("supra").length).toBeGreaterThan(0);
  });

  it("matches partial words", () => {
    expect(names("sky").some((n) => n.includes("Skyline"))).toBe(true);
  });

  it("matches collector numbers", () => {
    expect(names("084").some((n) => n.includes("R32"))).toBe(true);
  });

  it("matches by two-digit year shorthand with model", () => {
    // "23 supra" — 2023 Supra release
    expect(names("23 supra").some((n) => n.includes("Supra"))).toBe(true);
  });

  it("requires all terms to match (AND semantics)", () => {
    expect(names("skyline zonda")).toHaveLength(0);
  });

  it("returns nothing for an empty query", () => {
    expect(names("   ")).toHaveLength(0);
  });
});
