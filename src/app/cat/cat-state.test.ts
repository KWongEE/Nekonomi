import { describe, it, expect } from "vitest";
import {
  SHAPES,
  bowlLevel,
  cleanCatName,
  countShapeWindow,
  describeCat,
  hungerLabel,
  isCoat,
  restingPose,
  shapeFromCounts,
  shapeOn,
  shapePose,
  shapeWindowStart,
} from "./cat-state";

const HOUR = 60 * 60 * 1000;
const now = new Date("2026-12-23T18:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * HOUR);

describe("bowlLevel", () => {
  it("is empty when nothing has been logged yet", () => {
    expect(bowlLevel(null, now)).toBe(0);
    expect(hungerLabel(bowlLevel(null, now))).toBe("Hungry");
  });

  it("is full right after a meal", () => {
    expect(bowlLevel(now, now)).toBe(3);
    expect(bowlLevel(hoursAgo(11.9), now)).toBe(3);
    expect(hungerLabel(3)).toBe("Full");
  });

  it("goes Content, then Peckish, then empty at 48 hours", () => {
    expect(bowlLevel(hoursAgo(12), now)).toBe(2);
    expect(bowlLevel(hoursAgo(23.9), now)).toBe(2);
    expect(bowlLevel(hoursAgo(24), now)).toBe(1);
    expect(bowlLevel(hoursAgo(47.9), now)).toBe(1);
    expect(bowlLevel(hoursAgo(48), now)).toBe(0);
    expect(bowlLevel(hoursAgo(500), now)).toBe(0);
  });

  it("treats a meal logged in the future (clock skew) as just fed", () => {
    expect(bowlLevel(new Date(now.getTime() + HOUR), now)).toBe(3);
  });
});

describe("shapeFromCounts", () => {
  it("stays a Dumpling with fewer than 5 meals", () => {
    expect(shapeFromCounts(0, 0)).toBe(2);
    expect(shapeFromCounts(0, 4)).toBe(2);
    expect(shapeFromCounts(4, 0)).toBe(2);
  });

  it("is a Noodle when everything is home-cooked", () => {
    expect(SHAPES[shapeFromCounts(20, 0)]).toBe("Noodle");
  });

  it("is a Bao when everything is eaten out", () => {
    expect(SHAPES[shapeFromCounts(0, 20)]).toBe("Bao");
  });

  it("follows the thresholds, inclusive at each limit", () => {
    expect(shapeFromCounts(9, 1)).toBe(0); // 10% out
    expect(shapeFromCounts(17, 3)).toBe(1); // 15%
    expect(shapeFromCounts(3, 1)).toBe(2); // 4 meals: too few
    expect(shapeFromCounts(15, 5)).toBe(1); // 25%
    expect(shapeFromCounts(6, 4)).toBe(2); // 40%
    expect(shapeFromCounts(5, 5)).toBe(3); // 50%
    expect(shapeFromCounts(4, 6)).toBe(3); // 60%
    expect(shapeFromCounts(3, 7)).toBe(4); // 70%
  });
});

describe("the 28-day window", () => {
  const today = "2026-12-23";

  it("starts 27 days before today", () => {
    expect(shapeWindowStart(today)).toBe("2026-11-26");
  });

  it("counts meals inside the window and drops older and future ones", () => {
    const counts = countShapeWindow(
      [
        { kind: "out", eatenOn: "2026-11-25" }, // one day too old
        { kind: "out", eatenOn: "2026-11-26" }, // first day in
        { kind: "cooked", eatenOn: "2026-12-23" }, // today
        { kind: "cooked", eatenOn: "2026-12-24" }, // tomorrow
      ],
      today
    );
    expect(counts).toEqual({ cooked: 1, out: 1 });
  });

  it("changes shape as meals age out", () => {
    const meals = [
      ...Array.from({ length: 6 }, () => ({ kind: "out" as const, eatenOn: "2026-11-26" })),
      ...Array.from({ length: 6 }, () => ({ kind: "cooked" as const, eatenOn: "2026-12-20" })),
    ];
    expect(shapeOn(meals, today)).toBe(3); // 50% out
    expect(shapeOn(meals, "2026-12-24")).toBe(0); // the meals out have aged out: 6 home-cooked, 0% out
  });
});

describe("poses", () => {
  it("plays when fit, naps when chubby, and relaxes in the middle", () => {
    expect([0, 1, 2, 3, 4].map((s) => shapePose(s as 0 | 1 | 2 | 3 | 4))).toEqual(["play", "play", "idle", "nap", "nap"]);
  });

  it("sits by its bowl when hungry, whatever its shape", () => {
    expect(restingPose(0, 0)).toBe("hungry");
    expect(restingPose(0, 4)).toBe("hungry");
    expect(restingPose(1, 4)).toBe("nap");
  });
});

describe("name, coat and description", () => {
  it("cleans names", () => {
    expect(cleanCatName("  Mochi   the  Cat ")).toBe("Mochi the Cat");
    expect(cleanCatName("")).toBeNull();
    expect(cleanCatName("   ")).toBeNull();
    expect(cleanCatName("x".repeat(21))).toBeNull();
    expect(cleanCatName(5)).toBeNull();
  });

  it("knows the coats", () => {
    expect(isCoat("calico")).toBe(true);
    expect(isCoat("purple")).toBe(false);
  });

  it("describes the cat for screen readers", () => {
    expect(describeCat("Neko", "orange", 3, 2)).toBe("Neko, a Mochi-shaped orange tabby cat, napping. Content.");
    expect(describeCat("Kuro", "black", 0, 0)).toBe("Kuro, a Noodle-shaped black cat, sitting by its bowl, meowing. Hungry.");
  });
});
