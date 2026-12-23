import { describe, it, expect } from "vitest";
import { mealSprite, spriteNameKey, validateSprite } from "./sprites";

const row = (s: string) => s.padEnd(16, ".");
const good = {
  palette: ["#3D2516", "#f0a04b"],
  rows: [row("0000"), row("0110"), row("0110"), row("0000"), ...Array(12).fill(row(""))],
};

describe("validateSprite", () => {
  it("accepts a 16×16 drawing and lowercases its colors", () => {
    const sprite = validateSprite(good);
    expect(sprite?.palette).toEqual(["#3d2516", "#f0a04b"]);
    expect(sprite?.rows).toHaveLength(16);
  });

  it("rejects the wrong number of rows or a row of the wrong length", () => {
    expect(validateSprite({ ...good, rows: good.rows.slice(0, 15) })).toBeNull();
    expect(validateSprite({ ...good, rows: [...good.rows.slice(0, 15), "0".repeat(15)] })).toBeNull();
    expect(validateSprite({ ...good, rows: [...good.rows.slice(0, 15), "0".repeat(17)] })).toBeNull();
  });

  it("rejects bad colors and too many colors", () => {
    expect(validateSprite({ ...good, palette: ["red", "#f0a04b"] })).toBeNull();
    expect(validateSprite({ ...good, palette: ["#fff", "#f0a04b"] })).toBeNull();
    expect(validateSprite({ ...good, palette: Array(17).fill("#000000") })).toBeNull();
    expect(validateSprite({ ...good, palette: [] })).toBeNull();
  });

  it("rejects a pixel naming a color the palette doesn't have", () => {
    expect(validateSprite({ ...good, rows: [row("2"), ...good.rows.slice(1)] })).toBeNull();
  });

  it("rejects characters other than . and hex digits", () => {
    expect(validateSprite({ ...good, rows: [row("0x"), ...good.rows.slice(1)] })).toBeNull();
  });

  it("rejects an empty drawing and things that aren't drawings", () => {
    expect(validateSprite({ ...good, rows: Array(16).fill(row("")) })).toBeNull();
    expect(validateSprite(null)).toBeNull();
    expect(validateSprite("sprite")).toBeNull();
    expect(validateSprite({ palette: "#000000", rows: good.rows })).toBeNull();
  });
});

describe("spriteNameKey", () => {
  it("ignores case and spacing", () => {
    expect(spriteNameKey("  Pad   Thai ")).toBe("pad thai");
    expect(spriteNameKey("pad thai")).toBe(spriteNameKey("PAD THAI"));
  });
});

describe("mealSprite", () => {
  const sprite = validateSprite(good)!;

  it("is a takeout box for meals out, whatever their name", () => {
    expect(mealSprite("out", sprite)).toEqual({ kind: "takeout" });
  });

  it("is the drawing for a home meal that has one, else a generic dish", () => {
    expect(mealSprite("cooked", sprite)).toEqual({ kind: "drawn", sprite });
    expect(mealSprite("cooked", null)).toEqual({ kind: "generic-dish" });
  });
});
