import { describe, it, expect } from "vitest";
import { CAT_COATS } from "./coats";
import type { Pose, ShapeStep } from "./cat-state";
import { HEIGHT, PALETTES, WIDTH, bowlMeterGrid, catFrames, toRuns } from "./pixels";

const POSES: Pose[] = ["idle", "play", "nap", "hungry", "eat"];
const SHAPES: ShapeStep[] = [0, 1, 2, 3, 4];

/** How many columns have fur in the given rows. */
function furWidth(grid: string[][], rows: number[]): number {
  let widest = 0;
  for (const y of rows) widest = Math.max(widest, grid[y].filter((k) => k && k !== "o" && k !== "g").length);
  return widest;
}

describe("catFrames", () => {
  it("draws every pose at every shape on a 40×32 grid", () => {
    for (const pose of POSES) {
      for (const shape of SHAPES) {
        const frames = catFrames(pose, shape);
        expect(frames.length).toBeGreaterThanOrEqual(2);
        for (const { grid, ms } of frames) {
          expect(grid).toHaveLength(HEIGHT);
          expect(grid.every((row) => row.length === WIDTH)).toBe(true);
          expect(ms).toBeGreaterThan(0);
        }
      }
    }
  });

  it("only uses keys every coat has a color for", () => {
    const used = new Set<string>();
    for (const pose of POSES) for (const shape of SHAPES) for (const f of catFrames(pose, shape)) f.grid.flat().forEach((k) => k && used.add(k));
    for (const coat of CAT_COATS) for (const key of used) expect(PALETTES[coat][key], `${coat}.${key}`).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("gets wider from Noodle to Bao, sitting and napping", () => {
    const sitting = SHAPES.map((s) => furWidth(catFrames("idle", s)[0].grid, [22, 23, 24, 25]));
    const napping = SHAPES.map((s) => furWidth(catFrames("nap", s)[0].grid, [26, 27, 28]));
    for (let i = 1; i < 5; i++) {
      expect(sitting[i]).toBeGreaterThan(sitting[i - 1]);
      expect(napping[i]).toBeGreaterThan(napping[i - 1]);
    }
  });

  it("meows only when hungry", () => {
    expect(catFrames("hungry", 2).some((f) => f.say === "meow")).toBe(true);
    expect(catFrames("idle", 2).some((f) => f.say)).toBe(false);
  });

  it("reuses the frames it built", () => {
    expect(catFrames("nap", 3)).toBe(catFrames("nap", 3));
  });
});

describe("toRuns", () => {
  it("merges neighboring cells of one key and skips empty ones", () => {
    expect(toRuns([["a", "a", "", "b"], ["", "", "", ""]])).toEqual([
      { x: 0, y: 0, w: 2, key: "a" },
      { x: 3, y: 0, w: 1, key: "b" },
    ]);
  });

  it("redraws a frame exactly", () => {
    const grid = catFrames("idle", 2)[0].grid;
    const redrawn = Array.from({ length: HEIGHT }, () => Array<string>(WIDTH).fill(""));
    for (const r of toRuns(grid)) for (let i = 0; i < r.w; i++) redrawn[r.y][r.x + i] = r.key;
    expect(redrawn).toEqual(grid);
  });
});

describe("bowlMeterGrid", () => {
  it("has more food the fuller the cat is", () => {
    const food = ([0, 1, 2, 3] as const).map((l) => bowlMeterGrid(l).flat().filter((k) => k === "d" || k === "D").length);
    expect(food[0]).toBe(0);
    expect(food[1]).toBeGreaterThan(food[0]);
    expect(food[2]).toBeGreaterThan(food[1]);
    expect(food[3]).toBeGreaterThan(food[2]);
  });
});
