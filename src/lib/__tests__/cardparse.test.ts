import { describe, expect, it } from "vitest";
import { parseCardText } from "../cardparse";

describe("parseCardText", () => {
  it("parses a clean mainline card", () => {
    const r = parseCardText(
      [
        "HOT WHEELS",
        "NISSAN SKYLINE GT-R (R32)",
        "HW TURBO 4/10",
        "84/250",
        "©2024 Mattel, Inc. All Rights Reserved.",
        "MADE IN MALAYSIA",
      ].join("\n"),
    );
    expect(r.model_name).toBe("NISSAN SKYLINE GT-R (R32)");
    expect(r.manufacturer).toBe("Nissan");
    expect(r.series_name).toBe("HW Turbo");
    expect(r.series_number).toBe("4/10");
    expect(r.mainline_number).toBe("84/250");
    expect(r.release_year).toBe(2024);
    expect(r.flags.is_mainline).toBe(true);
    expect(r.confidence).toBe("high");
  });

  it("survives OCR noise and odd spacing", () => {
    const r = parseCardText(
      [
        "HOT WHEELS =",
        "TOYOTA  SUPRA |",
        "HW J-IMPORTS  7 / 10",
        "112 /250",
        "(C) 2023 MATTEL",
        "WARNING: CHOKING HAZARD - Small parts",
      ].join("\n"),
    );
    expect(r.model_name).toContain("TOYOTA");
    expect(r.manufacturer).toBe("Toyota");
    expect(r.series_name).toBe("HW J-Imports");
    expect(r.series_number).toBe("7/10");
    expect(r.mainline_number).toBe("112/250");
    expect(r.release_year).toBe(2023);
  });

  it("flags premium series", () => {
    const r = parseCardText("PORSCHE 911 GT3\nCAR CULTURE\nDeutschland Design");
    expect(r.series_name).toBe("Car Culture");
    expect(r.flags.is_premium).toBe(true);
    expect(r.flags.is_mainline).toBeUndefined();
    expect(r.manufacturer).toBe("Porsche");
  });

  it("does not read the mainline fraction as a series number", () => {
    const r = parseCardText("MCLAREN F1\n7/250");
    expect(r.mainline_number).toBe("7/250");
    expect(r.series_number).toBeNull();
  });

  it("falls back to the longest plausible line when no make matches", () => {
    const r = parseCardText(
      "HOT WHEELS\nTWIN MILL III\nHW EXOTICS\nMADE IN THAILAND",
    );
    expect(r.model_name).toBe("TWIN MILL III");
    expect(r.manufacturer).toBeNull();
    expect(r.series_name).toBe("HW Exotics");
  });

  it("collector number via hash", () => {
    const r = parseCardText("DATSUN 510\n#045");
    expect(r.collector_number).toBe("045");
    expect(r.manufacturer).toBe("Datsun");
  });

  it("word boundaries: 'mini' does not match inside other words", () => {
    const r = parseCardText("ALUMINIUM RACER\n5/10");
    expect(r.manufacturer).toBeNull();
  });

  it("garbage in → low confidence, no invented fields", () => {
    const r = parseCardText("%%% ??? \n xx \n 3");
    expect(r.model_name).toBeNull();
    expect(r.series_name).toBeNull();
    expect(r.confidence).toBe("low");
  });

  it("empty input is safe", () => {
    expect(() => parseCardText("")).not.toThrow();
    expect(parseCardText("").confidence).toBe("low");
  });
});

describe("OCR noise cleanup (real-world card reads)", () => {
  it("cleans '25 NISSAN SILVIA (513) z' to the real name", () => {
    const r = parseCardText(
      "HOT WHEELS\nNEW FOR 2020\n25 NISSAN SILVIA (513) z\n7/10\nITS NOT THE SAME",
    );
    expect(r.model_name).toBe("NISSAN SILVIA (S13)");
    expect(r.manufacturer).toBe("Nissan");
    expect(r.release_year).toBe(2020);
    expect(r.series_number).toBe("7/10");
  });

  it("keeps legitimate numbers inside model names", () => {
    const r = parseCardText("PORSCHE 911 GT3 RS\n5/10");
    expect(r.model_name).toBe("PORSCHE 911 GT3 RS");
  });

  it("does not strip apostrophe-year prefixes", () => {
    const r = parseCardText("'68 DODGE DART\n3/10");
    expect(r.model_name).toContain("68 DODGE DART");
  });

  it("reads the NEW FOR badge year over other digits", () => {
    const r = parseCardText("TOYOTA SUPRA\nNEW-FOR-2021\n111/250");
    expect(r.release_year).toBe(2021);
  });
});

describe("180SX card read (real-world)", () => {
  it("cleans \"for] '96 NISSAN T80SX TYPE X 3\"", () => {
    const r = parseCardText(
      "HOT WHEELS\nfor] '96 NISSAN T80SX TYPE X 3\n6/10\n211/250\nHW: THE '90S",
    );
    expect(r.model_name).toBe("'96 NISSAN 180SX TYPE X");
    expect(r.manufacturer).toBe("Nissan");
    expect(r.series_number).toBe("6/10");
    expect(r.mainline_number).toBe("211/250");
    expect(r.series_name).toBe("HW The '90s");
  });

  it("keeps multi-digit endings and T+single-digit names", () => {
    expect(parseCardText("'69 CHEVELLE SS 396\n4/10").model_name).toBe(
      "'69 CHEVELLE SS 396",
    );
    expect(parseCardText("VOLKSWAGEN T2 PICKUP\n4/10").model_name).toBe(
      "VOLKSWAGEN T2 PICKUP",
    );
  });
});
