import { describe, it, expect } from "vitest";
import { addDays, daysBetween, formatMealDate, localToday, mealDisplayName, validateMeal } from "./meals";

const NOW = new Date("2026-12-18T15:00:00Z");

describe("validateMeal", () => {
  const base = { kind: "out", name: "  Ramen   night ", eatenOn: "2026-12-18", today: "2026-12-18" };

  it("accepts a meal and tidies its name", () => {
    expect(validateMeal(base, NOW)).toEqual({
      ok: true,
      meal: { kind: "out", name: "Ramen night", eatenOn: "2026-12-18" },
    });
  });

  it("stores an empty name as null", () => {
    expect(validateMeal({ ...base, kind: "cooked", name: "   " }, NOW)).toMatchObject({
      ok: true,
      meal: { kind: "cooked", name: null },
    });
  });

  it("allows today through 7 days back, and nothing else", () => {
    expect(validateMeal({ ...base, eatenOn: "2026-12-11" }, NOW).ok).toBe(true);
    expect(validateMeal({ ...base, eatenOn: "2026-12-10" }, NOW).ok).toBe(false);
    expect(validateMeal({ ...base, eatenOn: "2026-12-19" }, NOW).ok).toBe(false);
  });

  it("trusts the browser's date only within a day of the server's", () => {
    // Late evening in Hawaii is already tomorrow in UTC, and vice versa in Kiribati.
    expect(validateMeal({ ...base, today: "2026-12-17", eatenOn: "2026-12-17" }, NOW).ok).toBe(true);
    expect(validateMeal({ ...base, today: "2026-12-19", eatenOn: "2026-12-19" }, NOW).ok).toBe(true);
    expect(validateMeal({ ...base, today: "2027-01-05", eatenOn: "2027-01-05" }, NOW).ok).toBe(false);
  });

  it("rejects unknown kinds, invalid dates and overlong names", () => {
    expect(validateMeal({ ...base, kind: "recipe" }, NOW).ok).toBe(false);
    expect(validateMeal({ ...base, eatenOn: "2026-02-31" }, NOW).ok).toBe(false);
    expect(validateMeal({ ...base, eatenOn: "yesterday" }, NOW).ok).toBe(false);
    expect(validateMeal({ ...base, name: "x".repeat(101) }, NOW).ok).toBe(false);
    expect(validateMeal({ ...base, name: 42 }, NOW)).toMatchObject({ ok: true, meal: { name: null } });
  });
});

describe("dates", () => {
  it("counts and steps days across months and leap years", () => {
    expect(daysBetween("2026-12-11", "2026-12-18")).toBe(7);
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("reads today from the local clock, not UTC", () => {
    expect(localToday(new Date(2026, 11, 18, 23, 30))).toBe("2026-12-18");
  });

  it("formats log dates, adding the year only when it differs", () => {
    expect(formatMealDate("2026-12-18", 2026)).toBe("Fri, Dec 18");
    expect(formatMealDate("2025-12-31", 2026)).toBe("Wed, Dec 31, 2025");
  });

  it("names unnamed meals by kind", () => {
    expect(mealDisplayName("out", null)).toBe("Meal out");
    expect(mealDisplayName("cooked", null)).toBe("Home-cooked meal");
    expect(mealDisplayName("cooked", "Stir fry")).toBe("Stir fry");
  });
});
