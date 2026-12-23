import { describe, it, expect } from "vitest";
import { spriteFromOutput } from "./sprite-drawer";

// Claude's reply has 16 named rows and 16 palette slots (Issue #25).
const rowsOf = (...top: string[]) =>
  Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`r${String(i).padStart(2, "0")}`, (top[i] ?? "").padEnd(16, ".")]));
const paletteOf = (...colors: string[]) =>
  Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i.toString(16), colors[i] ?? "#000000"]));

describe("spriteFromOutput", () => {
  it("puts the rows in order and keeps the palette up to the highest color used", () => {
    const sprite = spriteFromOutput({ palette: paletteOf("#111111", "#222222", "#333333"), rows: rowsOf("0", ".2") });
    expect(sprite?.palette).toEqual(["#111111", "#222222", "#333333"]);
    expect(sprite?.rows[0]).toBe("0...............");
    expect(sprite?.rows[1]).toBe(".2..............");
    expect(sprite?.rows).toHaveLength(16);
  });

  it("keeps a high color digit's slot, filled with the placeholder", () => {
    const sprite = spriteFromOutput({ palette: paletteOf("#111111"), rows: rowsOf("0f") });
    expect(sprite?.palette).toHaveLength(16);
  });

  it("rejects a missing row, an empty drawing, or a reply that isn't one", () => {
    const rows = rowsOf("0");
    delete rows.r07;
    expect(spriteFromOutput({ palette: paletteOf("#111111"), rows })).toBeNull();
    expect(spriteFromOutput({ palette: paletteOf("#111111"), rows: rowsOf() })).toBeNull();
    expect(spriteFromOutput(null)).toBeNull();
    expect(spriteFromOutput({ palette: paletteOf("red"), rows: rowsOf("0") })).toBeNull();
  });
});
