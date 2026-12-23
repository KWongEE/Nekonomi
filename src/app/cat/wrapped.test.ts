import { describe, it, expect } from "vitest";
import {
  bestMonth,
  buildWrapped,
  catJourney,
  cuisineCounts,
  eatOutWeekday,
  favoriteMeal,
  homeWrappedYear,
  journeyCaption,
  longestStreak,
  percent,
  tastiesWeeks,
  wrappedTitle,
  wrappedYears,
  type Wrapped,
  type WrappedMeal,
} from "./wrapped";
import type { Cuisine } from "./cuisines";

const cooked = (eatenOn: string, name: string | null = null, cuisine: Cuisine | null = null): WrappedMeal => ({
  kind: "cooked",
  name,
  eatenOn,
  cuisine,
});
const out = (eatenOn: string, name: string | null = null, cuisine: Cuisine | null = null): WrappedMeal => ({
  kind: "out",
  name,
  eatenOn,
  cuisine,
});
// n meals on consecutive days from `from`.
const days = (n: number, from: string, make: (d: string) => WrappedMeal) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return make(d.toISOString().slice(0, 10));
  });

describe("percent", () => {
  it("rounds, and is 0 for nothing", () => {
    expect(percent(2, 3)).toBe(67);
    expect(percent(0, 0)).toBe(0);
  });
});

describe("favoriteMeal", () => {
  it("counts names with case and spacing ignored, shown as first written", () => {
    const fav = favoriteMeal([cooked("2026-01-02", "Pad Thai"), cooked("2026-02-01", " pad   THAI"), cooked("2026-03-01", "Soup")]);
    expect(fav).toEqual({ name: "Pad Thai", count: 2 });
  });

  it("gives ties to the name eaten first, whatever order they're listed in", () => {
    const fav = favoriteMeal([cooked("2026-05-01", "Soup"), cooked("2026-05-02", "Soup"), cooked("2026-01-01", "Dal"), cooked("2026-01-03", "Dal")]);
    expect(fav?.name).toBe("Dal");
  });

  it("ignores unnamed meals and needs a name twice", () => {
    expect(favoriteMeal([cooked("2026-01-01"), cooked("2026-01-02"), cooked("2026-01-03", "Toast")])).toBeNull();
    expect(favoriteMeal([])).toBeNull();
  });
});

describe("cuisineCounts", () => {
  it("leaves out Unknown and unset cuisines, most first", () => {
    const result = cuisineCounts([
      ...days(3, "2026-01-01", (d) => cooked(d, "x", "Italian")),
      ...days(2, "2026-02-01", (d) => cooked(d, "x", "Thai")),
      ...days(4, "2026-03-01", (d) => cooked(d, "x", "Unknown")),
      cooked("2026-04-01"),
    ]);
    expect(result).toEqual({
      top: "Italian",
      known: 5,
      counts: [
        { cuisine: "Italian", count: 3 },
        { cuisine: "Thai", count: 2 },
      ],
    });
  });

  it("gives a tie to the cuisine eaten first, and needs 5 known", () => {
    expect(
      cuisineCounts([...days(3, "2026-06-01", (d) => out(d, "x", "Thai")), ...days(3, "2026-01-01", (d) => out(d, "x", "Korean"))])?.top
    ).toBe("Korean");
    expect(cuisineCounts(days(4, "2026-01-01", (d) => out(d, "x", "Thai")))).toBeNull();
  });
});

describe("eatOutWeekday", () => {
  it("finds the busiest eating-out day, Monday first", () => {
    // 2026-01-03 and 2026-01-10 are Saturdays; 2026-01-05 is a Monday.
    const result = eatOutWeekday([out("2026-01-03"), out("2026-01-10"), out("2026-01-17"), out("2026-01-05"), out("2026-01-06"), cooked("2026-01-07")]);
    expect(result).toEqual({ weekday: 5, counts: [1, 1, 0, 0, 0, 3, 0] });
  });

  it("gives ties to the earlier weekday and needs 5 meals out", () => {
    expect(eatOutWeekday([out("2026-01-05"), out("2026-01-12"), out("2026-01-03"), out("2026-01-10"), out("2026-01-07")])?.weekday).toBe(0);
    expect(eatOutWeekday(days(4, "2026-01-01", (d) => out(d)))).toBeNull();
  });
});

describe("longestStreak", () => {
  it("counts consecutive days with a home-cooked meal, through Feb 29 in a leap year", () => {
    const streak = longestStreak([cooked("2028-02-28"), cooked("2028-02-29"), cooked("2028-02-29"), cooked("2028-03-01"), cooked("2028-03-03")]);
    expect(streak).toEqual({ days: 3, from: "2028-02-28", to: "2028-03-01" });
  });

  it("breaks on a day with only meals out, and gives ties to the earlier run", () => {
    const streak = longestStreak([cooked("2026-01-01"), cooked("2026-01-02"), out("2026-01-03"), cooked("2026-01-04"), cooked("2026-01-05")]);
    expect(streak).toEqual({ days: 2, from: "2026-01-01", to: "2026-01-02" });
  });

  it("needs 2 days", () => {
    expect(longestStreak([cooked("2026-01-01"), cooked("2026-01-03")])).toBeNull();
    expect(longestStreak([])).toBeNull();
  });
});

describe("bestMonth", () => {
  it("picks the highest home-cooked share among months with 5+ meals", () => {
    const meals = [
      ...days(4, "2026-01-01", (d) => cooked(d)), // 4 of 4, too few
      ...days(5, "2026-03-01", (d) => cooked(d)),
      out("2026-03-10"), // March: 5 of 6
      ...days(4, "2026-05-01", (d) => cooked(d)),
      out("2026-05-10"), // May: 4 of 5 (less than 5/6)
    ];
    expect(bestMonth(meals)).toEqual({ month: 3, cooked: 5, total: 6 });
  });

  it("gives ties to the earlier month, and is null when no month has enough", () => {
    const meals = [...days(5, "2026-02-01", (d) => cooked(d)), ...days(5, "2026-07-01", (d) => cooked(d))];
    expect(bestMonth(meals)?.month).toBe(2);
    expect(bestMonth(days(4, "2026-01-01", (d) => cooked(d)))).toBeNull();
  });
});

describe("tastiesWeeks", () => {
  it("judges finished weeks from the first meal's week, each by its own allowance", () => {
    // 2026-01-05 is a Monday. Weeks: Jan 5 (2 out, allowance 4 ✓), Jan 12 (2 out, allowance 1 ✗), Jan 19 (in progress).
    const meals = [cooked("2026-01-05"), out("2026-01-06"), out("2026-01-07"), out("2026-01-13"), out("2026-01-14")];
    const history = [{ weekStart: "2026-01-12", allowance: 1 }];
    expect(tastiesWeeks(meals, history, 2026, "2026-01-21")).toEqual({ within: 1, weeks: 2 });
  });

  it("starts at the first Monday of the year when the first meal's week began in December", () => {
    // Jan 1 2026 is a Thursday: the week of Dec 29, 2025 belongs to 2025.
    expect(tastiesWeeks([cooked("2026-01-01")], [], 2026, "2026-01-20")).toEqual({ within: 2, weeks: 2 });
  });

  it("counts a week starting in late December, with its meals out in January", () => {
    // 2025-12-29 is a Monday; 5 meals out that week, two of them in January.
    const meals = [cooked("2025-12-29"), out("2025-12-29"), out("2025-12-30"), out("2025-12-31"), out("2026-01-01"), out("2026-01-02")];
    expect(tastiesWeeks(meals, [], 2025, "2026-01-10")).toEqual({ within: 0, weeks: 1 });
  });

  it("is null with no meals or no finished week", () => {
    expect(tastiesWeeks([], [], 2026, "2026-06-01")).toBeNull();
    expect(tastiesWeeks([cooked("2026-01-05")], [], 2026, "2026-01-08")).toBeNull();
  });
});

describe("catJourney", () => {
  it("compares Jan 1 with the year's end, or today", () => {
    const meals = [...days(10, "2025-12-10", (d) => cooked(d)), ...days(10, "2026-06-01", (d) => out(d))];
    expect(catJourney(meals, 2026, "2026-06-10")).toEqual({
      from: { date: "2026-01-01", shape: 0 },
      to: { date: "2026-06-10", shape: 4 },
    });
    expect(catJourney(meals, 2026, "2027-02-01")?.to.date).toBe("2026-12-31");
  });

  it("starts when the household's first meal was, and is null with none by the end", () => {
    expect(catJourney([cooked("2026-03-04")], 2026, "2026-04-01")?.from.date).toBe("2026-03-04");
    expect(catJourney([cooked("2027-01-04")], 2026, "2027-02-01")).toBeNull();
    expect(catJourney([], 2026, "2026-04-01")).toBeNull();
  });
});

describe("journeyCaption", () => {
  const j = (a: 0 | 1 | 2 | 3 | 4, b: 0 | 1 | 2 | 3 | 4) => ({ from: { date: "", shape: a }, to: { date: "", shape: b } });
  it("says which way the cat went", () => {
    expect(journeyCaption("Neko", j(0, 3))).toBe("Neko went from Noodle to Mochi. Worth it.");
    expect(journeyCaption("Neko", j(4, 1))).toMatch(/^Neko went from Bao to Breadstick/);
    expect(journeyCaption("Neko", j(2, 2))).toMatch(/^Neko stayed a Dumpling/);
  });
});

describe("wrappedTitle", () => {
  const base: Omit<Wrapped, "title"> = {
    year: 2026, soFar: false, total: 20, cooked: 10, out: 10, homeShare: 50, enough: true,
    cuisines: null, favoriteCooked: null, favoriteOut: null, eatOutDay: null, streak: null,
    bestMonth: null, tasties: null, journey: null,
  };
  const journey = (shape: 0 | 1 | 2 | 3 | 4) => ({ from: { date: "", shape: 2 as const }, to: { date: "", shape } });

  it("puts habits first, then cuisine, then the cat, then home cooking", () => {
    const cuisines = { top: "Japanese" as const, known: 10, counts: [{ cuisine: "Japanese" as const, count: 3 }] };
    const all = { ...base, streak: { days: 30, from: "", to: "" }, cuisines, journey: journey(0), homeShare: 90 };
    expect(wrappedTitle(all)).toBe("Streak Master");
    expect(wrappedTitle({ ...all, streak: null, favoriteOut: { name: "x", count: 20 } })).toBe("Creature of Habit");
    expect(wrappedTitle({ ...all, streak: null })).toBe("Ramen Royalty");
    expect(wrappedTitle({ ...all, streak: null, cuisines: null })).toBe("Noodle Whisperer");
    expect(wrappedTitle({ ...all, streak: null, cuisines: null, journey: journey(4) })).toBe("Proud Bao Parent");
    expect(wrappedTitle({ ...all, streak: null, cuisines: null, journey: journey(2) })).toBe("Home Chef");
  });

  it("needs a cuisine at 30% of known cuisines, and has no title for Other", () => {
    const at = (cuisine: Cuisine, count: number) => ({ ...base, cuisines: { top: cuisine, known: 10, counts: [{ cuisine, count }] } });
    expect(wrappedTitle(at("Italian", 3))).toBe("Pasta Prodigy");
    expect(wrappedTitle(at("Italian", 2))).toBe("Balanced Eater");
    expect(wrappedTitle(at("Other", 9))).toBe("Balanced Eater");
  });

  it("goes by home-cooked share last", () => {
    expect([80, 60, 40, 20, 19].map((homeShare) => wrappedTitle({ ...base, homeShare }))).toEqual([
      "Home Chef", "Kitchen Regular", "Balanced Eater", "Out-and-About", "Takeout Connoisseur",
    ]);
  });
});

describe("buildWrapped", () => {
  it("keeps to the year, and only shows statistics with 10+ meals", () => {
    const meals = [...days(9, "2026-03-01", (d) => cooked(d, "Soup")), cooked("2025-12-31"), cooked("2027-01-01")];
    const thin = buildWrapped({ year: 2026, today: "2026-06-01", meals, allowances: [], householdMeals: meals });
    expect(thin).toMatchObject({ total: 9, enough: false, streak: null, favoriteCooked: null, journey: null });

    const full = buildWrapped({ year: 2026, today: "2026-06-01", meals: [...meals, cooked("2026-03-10", "Soup")], allowances: [], householdMeals: meals });
    expect(full).toMatchObject({ total: 10, cooked: 10, homeShare: 100, enough: true, soFar: true, favoriteCooked: { name: "Soup", count: 10 } });
    expect(full.streak?.days).toBe(10);
  });

  it("handles an empty year", () => {
    const w = buildWrapped({ year: 2026, today: "2027-01-05", meals: [], allowances: [], householdMeals: [] });
    expect(w).toMatchObject({ total: 0, homeShare: 0, enough: false, soFar: false, title: "Takeout Connoisseur" });
  });

  it("is final after the year ends", () => {
    expect(buildWrapped({ year: 2026, today: "2026-12-31", meals: [], allowances: [], householdMeals: [] }).soFar).toBe(true);
    expect(buildWrapped({ year: 2026, today: "2027-01-01", meals: [], allowances: [], householdMeals: [] }).soFar).toBe(false);
  });
});

describe("wrappedYears and homeWrappedYear", () => {
  it("lists the first meal's year through this year", () => {
    expect(wrappedYears("2024-11-02", "2026-03-01")).toEqual([2024, 2025, 2026]);
    expect(wrappedYears(null, "2026-03-01")).toEqual([2026]);
  });

  it("shows the home card in December and January only", () => {
    expect(homeWrappedYear("2026-12-01")).toBe(2026);
    expect(homeWrappedYear("2027-01-31")).toBe(2026);
    expect(homeWrappedYear("2027-02-01")).toBeNull();
    expect(homeWrappedYear("2026-11-30")).toBeNull();
  });
});
