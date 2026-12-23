import { describe, it, expect } from "vitest";
import { canonicalUnit, convertAmount, formatAmount, formatQuantity, roundAmount } from "./units";

describe("canonicalUnit", () => {
  it.each([
    ["cup", "cup"],
    ["Cups", "cup"],
    ["c", "cup"],
    ["Tbsp.", "tbsp"],
    ["tablespoons", "tbsp"],
    ["tsp", "tsp"],
    ["Teaspoon", "tsp"],
    ["Fl. Oz.", "fl oz"],
    ["fluid ounces", "fl oz"],
    ["grams", "g"],
    ["KG", "kg"],
    ["lbs", "lb"],
    ["Litres", "l"],
    ["mL", "ml"],
  ])("maps %s to %s", (input, expected) => {
    expect(canonicalUnit(input)).toBe(expected);
  });

  it("matches unknown units ignoring case and a plural ending", () => {
    expect(canonicalUnit("Cans")).toBe(canonicalUnit("can"));
    expect(canonicalUnit("boxes")).toBe(canonicalUnit("box"));
    expect(canonicalUnit("bunches")).toBe(canonicalUnit("bunch"));
    expect(canonicalUnit("pieces")).toBe(canonicalUnit("piece"));
    expect(canonicalUnit("glass")).toBe("glass");
  });

  it("treats empty and missing units as a plain count", () => {
    expect(canonicalUnit(null)).toBe("");
    expect(canonicalUnit(undefined)).toBe("");
    expect(canonicalUnit("  ")).toBe("");
  });
});

describe("convertAmount", () => {
  it("converts within mass", () => {
    expect(convertAmount(250, "g", "kg")).toBeCloseTo(0.25);
    expect(convertAmount(1, "lb", "oz")).toBeCloseTo(16);
    expect(convertAmount(1, "kg", "lb")).toBeCloseTo(2.2046, 3);
  });

  it("converts within volume", () => {
    expect(convertAmount(1, "tbsp", "tsp")).toBeCloseTo(3);
    expect(convertAmount(1, "cup", "tbsp")).toBeCloseTo(16);
    expect(convertAmount(1, "cup", "fl oz")).toBeCloseTo(8);
    expect(convertAmount(500, "ml", "l")).toBeCloseTo(0.5);
    expect(convertAmount(2, "cups", "Cup")).toBe(2);
  });

  it("converts identical units, including unknown and empty ones", () => {
    expect(convertAmount(2, "can", "Cans")).toBe(2);
    expect(convertAmount(3, null, "")).toBe(3);
  });

  it("refuses to convert across families or between different unknown units", () => {
    expect(convertAmount(2, "cup", "g")).toBeNull();
    expect(convertAmount(2, "cup", "bag")).toBeNull();
    expect(convertAmount(2, "can", "jar")).toBeNull();
    expect(convertAmount(2, "g", null)).toBeNull();
  });
});

describe("roundAmount", () => {
  it("keeps 2 decimals", () => {
    expect(roundAmount(0.3333)).toBe(0.33);
    expect(roundAmount(1.005 + 1e-9)).toBe(1.01);
    expect(roundAmount(2)).toBe(2);
  });
});

describe("formatAmount", () => {
  it("drops trailing zeros", () => {
    expect(formatAmount(1.5, "kg")).toBe("1.5");
    expect(formatAmount(2, null)).toBe("2");
    expect(formatAmount(0.333333, "g")).toBe("0.33");
  });

  it("uses fractions for cups and spoons when close", () => {
    expect(formatAmount(1 / 3, "cup")).toBe("⅓");
    expect(formatAmount(0.33, "cups")).toBe("⅓");
    expect(formatAmount(1.5, "tbsp")).toBe("1 ½");
    expect(formatAmount(0.75, "tsp")).toBe("¾");
    expect(formatAmount(2.67, "cup")).toBe("2 ⅔");
    expect(formatAmount(2, "cup")).toBe("2");
  });

  it("falls back to decimals when no fraction is close", () => {
    expect(formatAmount(0.4, "cup")).toBe("0.4");
    expect(formatAmount(0.5, "g")).toBe("0.5");
  });
});

describe("formatQuantity", () => {
  it("adds the unit when there is one", () => {
    expect(formatQuantity(2, "cup")).toBe("2 cup");
    expect(formatQuantity(3, null)).toBe("3");
    expect(formatQuantity(0.5, "tsp")).toBe("½ tsp");
  });
});
