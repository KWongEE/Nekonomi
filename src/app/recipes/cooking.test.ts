import { describe, it, expect } from "vitest";
import {
  pantryChange,
  parseAmount,
  parseMultiplier,
  planRow,
  scaleAmount,
  summarizeCook,
  type CookOutcome,
} from "./cooking";

const item = (quantity: string | null, unit: string | null) => ({ quantity, unit });

describe("planRow", () => {
  it("has nothing to take when the ingredient isn't in the pantry", () => {
    expect(planRow(2, "cup", null)).toEqual({ kind: "absent" });
  });

  it("leaves the pantry alone when none was used", () => {
    expect(planRow(0, "cup", item("2", "bag"))).toEqual({ kind: "unused" });
  });

  it("works out the new amount when units convert", () => {
    expect(planRow(250, "g", item("1", "kg"))).toEqual({ kind: "auto", remaining: 0.75, overdrawn: false });
    expect(planRow(2, "eggs", item("12", "Eggs"))).toEqual({ kind: "auto", remaining: 10, overdrawn: false });
    expect(planRow(3, null, item("12", null))).toEqual({ kind: "auto", remaining: 9, overdrawn: false });
  });

  it("runs out at exactly 0", () => {
    expect(planRow(2, "cup", item("32", "tbsp"))).toEqual({ kind: "auto", remaining: 0, overdrawn: false });
  });

  it("stops at 0 and flags it when the recipe uses more than the pantry has", () => {
    expect(planRow(3, null, item("2", null))).toEqual({ kind: "auto", remaining: 0, overdrawn: true });
  });

  it("asks, with nothing picked, when units can't convert or the pantry has no amount", () => {
    expect(planRow(2, "cup", item("1", "bag"))).toEqual({ kind: "ask", defaultChoice: null });
    expect(planRow(2, "cup", item(null, "cup"))).toEqual({ kind: "ask", defaultChoice: null });
    expect(planRow(2, "cup", item("200", "g"))).toEqual({ kind: "ask", defaultChoice: null });
  });

  it("starts on Unchanged when the recipe gives no amount", () => {
    expect(planRow(null, null, item("1", "bottle"))).toEqual({ kind: "ask", defaultChoice: "unchanged" });
  });
});

describe("pantryChange", () => {
  const bag = item("1", "bag");
  const ask = planRow(2, "cup", bag);

  it("does nothing for absent and unused rows", () => {
    expect(pantryChange({ kind: "absent" }, null, null)).toEqual({ kind: "none" });
    expect(pantryChange({ kind: "unused" }, bag, null)).toEqual({ kind: "none" });
  });

  it("sets the new amount in the pantry's unit, or removes it at 0", () => {
    const flour = item("1", "kg");
    expect(pantryChange(planRow(250, "g", flour), flour, null)).toEqual({ kind: "set", quantity: 0.75, unit: "kg" });
    expect(pantryChange(planRow(5, "kg", flour), flour, null)).toEqual({ kind: "remove" });
  });

  it("needs an answer when an ask row has no default", () => {
    expect(pantryChange(ask, bag, null)).toBeNull();
  });

  it("follows All gone / Some left / Unchanged", () => {
    expect(pantryChange(ask, bag, { choice: "gone", left: null, leftUnit: null })).toEqual({ kind: "remove" });
    expect(pantryChange(ask, bag, { choice: "unchanged", left: null, leftUnit: null })).toEqual({ kind: "none" });
    expect(pantryChange(ask, bag, { choice: "some", left: 0.5, leftUnit: null })).toEqual({
      kind: "set",
      quantity: 0.5,
      unit: "bag",
    });
  });

  it("treats Some left with nothing left as ran out", () => {
    expect(pantryChange(ask, bag, { choice: "some", left: 0, leftUnit: null })).toEqual({ kind: "remove" });
  });

  it("only takes a unit for Some left when the pantry has none", () => {
    const loose = item(null, null);
    const plan = planRow(2, "cup", loose);
    expect(pantryChange(plan, loose, { choice: "some", left: 300, leftUnit: "g" })).toEqual({
      kind: "set",
      quantity: 300,
      unit: "g",
    });
    expect(pantryChange(ask, bag, { choice: "some", left: 1, leftUnit: "g" })).toMatchObject({ unit: "bag" });
  });

  it("uses the default for an unanswered no-amount row", () => {
    const oil = item("1", "bottle");
    expect(pantryChange(planRow(null, null, oil), oil, null)).toEqual({ kind: "none" });
  });
});

describe("parseMultiplier", () => {
  it("accepts ¼× to 10×", () => {
    expect(parseMultiplier(0.25)).toBe(0.25);
    expect(parseMultiplier("1.5")).toBe(1.5);
    expect(parseMultiplier(10)).toBe(10);
  });

  it("rejects anything else", () => {
    expect(parseMultiplier(0.2)).toBeNull();
    expect(parseMultiplier(10.5)).toBeNull();
    expect(parseMultiplier("abc")).toBeNull();
    expect(parseMultiplier(null)).toBeNull();
  });
});

describe("parseAmount", () => {
  it("accepts numbers from 0 up", () => {
    expect(parseAmount("0")).toBe(0);
    expect(parseAmount(" 2.5 ")).toBe(2.5);
    expect(parseAmount(3)).toBe(3);
  });

  it("rejects blanks, negatives and huge numbers", () => {
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("-1")).toBeNull();
    expect(parseAmount("1e12")).toBeNull();
    expect(parseAmount(undefined)).toBeNull();
  });
});

describe("scaleAmount", () => {
  it("scales and rounds", () => {
    expect(scaleAmount("2", 0.5)).toBe(1);
    expect(scaleAmount("1", 1 / 3)).toBe(0.33);
    expect(scaleAmount("1.5", 2)).toBe(3);
  });

  it("keeps a missing amount missing", () => {
    expect(scaleAmount(null, 2)).toBeNull();
  });
});

describe("summarizeCook", () => {
  const o = (overrides: Partial<CookOutcome>): CookOutcome => ({
    name: "flour",
    used: 2,
    usedUnit: "cup",
    change: "set",
    addedToGrocery: false,
    ...overrides,
  });

  it("lists what was taken and what ran out", () => {
    expect(
      summarizeCook([o({ change: "remove" }), o({ name: "eggs", used: 3, usedUnit: null }), o({ name: "milk", change: "none" })])
    ).toBe("Took 2 cup flour and 3 eggs from the pantry, flour ran out.");
  });

  it("mentions the grocery list", () => {
    expect(summarizeCook([o({ change: "remove", addedToGrocery: true })])).toBe(
      "Took 2 cup flour from the pantry, flour ran out. Added flour to the grocery list."
    );
  });

  it("names an ingredient without an amount on its own", () => {
    expect(summarizeCook([o({ name: "olive oil", used: null, usedUnit: null, change: "remove" })])).toBe(
      "Took olive oil from the pantry, olive oil ran out."
    );
  });

  it("says when nothing came out of the pantry", () => {
    expect(summarizeCook([o({ change: "none" })])).toBe("Nothing came out of the pantry.");
    expect(summarizeCook([])).toBe("Nothing came out of the pantry.");
  });
});
