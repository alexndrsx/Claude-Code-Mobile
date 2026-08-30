import { describe, expect, it } from "vitest";
import {
  formatMoney,
  formatMoneyChange,
  formatPercent,
  parseMoney,
  percentChange,
} from "../currency";

describe("formatMoney", () => {
  it("formats AUD with two decimals", () => {
    expect(formatMoney(4)).toBe("$4.00");
    expect(formatMoney(12.5)).toBe("$12.50");
    expect(formatMoney(250)).toBe("$250.00");
  });
  it("handles null", () => {
    expect(formatMoney(null)).toBe("—");
  });
});

describe("formatMoneyChange", () => {
  it("signs the change", () => {
    expect(formatMoneyChange(8)).toBe("+$8.00");
    expect(formatMoneyChange(-3.5)).toBe("-$3.50");
  });
});

describe("percentChange", () => {
  it("computes gains", () => {
    expect(percentChange(4, 12)).toBe(200);
    expect(percentChange(12, 18)).toBe(50);
  });
  it("computes losses", () => {
    expect(percentChange(20, 15)).toBe(-25);
  });
  it("is null for zero/absent baselines", () => {
    expect(percentChange(0, 10)).toBeNull();
    expect(percentChange(null, 10)).toBeNull();
  });
});

describe("formatPercent", () => {
  it("formats with sign", () => {
    expect(formatPercent(200)).toBe("+200%");
    expect(formatPercent(-25)).toBe("-25%");
    expect(formatPercent(null)).toBe("—");
  });
});

describe("parseMoney", () => {
  it("parses common user input", () => {
    expect(parseMoney("$12.50")).toBe(12.5);
    expect(parseMoney(" 8 ")).toBe(8);
    expect(parseMoney("4,50")).toBe(4.5);
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("")).toBeNull();
  });
});
