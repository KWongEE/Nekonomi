import { describe, it, expect } from "vitest";
import { todayInTimeZone } from "./periods";
import {
  DEFAULT_TASTIES,
  allowanceForWeek,
  parseAllowance,
  tastieTokens,
  tastiesByWeek,
  tastiesText,
  weekStartOf,
  weekTastiesSummary,
} from "./tasties";

describe("weekStartOf", () => {
  it("starts weeks on Monday", () => {
    expect(weekStartOf("2026-12-21")).toBe("2026-12-21"); // Monday
    expect(weekStartOf("2026-12-23")).toBe("2026-12-21"); // Wednesday
  });

  it("puts Sunday in the week that began the Monday before", () => {
    expect(weekStartOf("2026-12-27")).toBe("2026-12-21");
  });

  it("starts a new week on the Sunday-to-Monday change", () => {
    expect(weekStartOf("2026-12-27")).not.toBe(weekStartOf("2026-12-28"));
    expect(weekStartOf("2026-12-28")).toBe("2026-12-28");
  });

  it("crosses months and years", () => {
    expect(weekStartOf("2027-01-01")).toBe("2026-12-28"); // a Friday
    expect(weekStartOf("2026-03-01")).toBe("2026-02-23"); // a Sunday
  });
});

describe("this week in the user's time zone", () => {
  // Sunday Dec 27, 23:30 in Los Angeles is already Monday Dec 28 in UTC.
  const lateSundayInLA = new Date("2026-12-28T07:30:00Z");

  it("is still last week late on Sunday in Los Angeles", () => {
    expect(weekStartOf(todayInTimeZone("America/Los_Angeles", lateSundayInLA))).toBe("2026-12-21");
  });

  it("is already the new week in UTC and further east", () => {
    expect(weekStartOf(todayInTimeZone("UTC", lateSundayInLA))).toBe("2026-12-28");
    expect(weekStartOf(todayInTimeZone("Asia/Tokyo", lateSundayInLA))).toBe("2026-12-28");
  });

  it("turns over at local midnight on Monday", () => {
    // Monday 00:00 in Tokyo is Sunday 15:00 UTC.
    expect(weekStartOf(todayInTimeZone("Asia/Tokyo", new Date("2026-12-27T14:59:00Z")))).toBe("2026-12-21");
    expect(weekStartOf(todayInTimeZone("Asia/Tokyo", new Date("2026-12-27T15:00:00Z")))).toBe("2026-12-28");
  });
});

describe("allowanceForWeek", () => {
  const history = [
    { weekStart: "2026-12-07", allowance: 3 },
    { weekStart: "2026-12-21", allowance: 6 },
  ];

  it("uses the default before any change", () => {
    expect(allowanceForWeek([], "2026-12-21")).toBe(DEFAULT_TASTIES);
    expect(allowanceForWeek(history, "2026-11-30")).toBe(DEFAULT_TASTIES);
  });

  it("uses the latest change on or before the week", () => {
    expect(allowanceForWeek(history, "2026-12-07")).toBe(3);
    expect(allowanceForWeek(history, "2026-12-14")).toBe(3);
    expect(allowanceForWeek(history, "2026-12-21")).toBe(6);
    expect(allowanceForWeek(history, "2027-01-04")).toBe(6);
  });

  it("doesn't depend on the history's order", () => {
    expect(allowanceForWeek([...history].reverse(), "2026-12-14")).toBe(3);
  });

  it("keeps an allowance of 0", () => {
    expect(allowanceForWeek([{ weekStart: "2026-12-21", allowance: 0 }], "2026-12-21")).toBe(0);
  });
});

describe("tastiesByWeek", () => {
  it("counts meals out per week and never home-cooked meals", () => {
    const counts = tastiesByWeek([
      { kind: "out", eatenOn: "2026-12-21" },
      { kind: "out", eatenOn: "2026-12-27" }, // Sunday, same week
      { kind: "cooked", eatenOn: "2026-12-22" },
      { kind: "out", eatenOn: "2026-12-28" }, // Monday, next week
    ]);
    expect(counts.get("2026-12-21")).toBe(2);
    expect(counts.get("2026-12-28")).toBe(1);
    expect(counts.size).toBe(2);
  });
});

describe("parseAllowance", () => {
  it("accepts whole numbers from 0 to 21", () => {
    expect(parseAllowance(0)).toBe(0);
    expect(parseAllowance("4")).toBe(4);
    expect(parseAllowance(21)).toBe(21);
  });

  it("rejects anything else", () => {
    expect(parseAllowance(-1)).toBeNull();
    expect(parseAllowance(22)).toBeNull();
    expect(parseAllowance(2.5)).toBeNull();
    expect(parseAllowance("")).toBeNull();
    expect(parseAllowance("four")).toBeNull();
    expect(parseAllowance(null)).toBeNull();
  });
});

describe("tastiesText and tastieTokens", () => {
  it("says how many of the allowance were used", () => {
    expect(tastiesText(2, 4)).toBe("2 of 4 Tasties");
    expect(tastiesText(0, 1)).toBe("0 of 1 Tastie");
  });

  it("shows the real count when over", () => {
    expect(tastiesText(5, 4)).toBe("5 of 4 Tasties");
    expect(tastieTokens(5, 4)).toEqual([true, true, true, true, true]);
  });

  it("fills used tokens first", () => {
    expect(tastieTokens(1, 3)).toEqual([true, false, false]);
    expect(tastieTokens(0, 0)).toEqual([]);
  });
});

describe("weekTastiesSummary", () => {
  it("is the plain count for one person", () => {
    expect(weekTastiesSummary([{ name: "You", used: 2, allowance: 4 }])).toBe("2 of 4 Tasties");
  });

  it("lists each member in Household mode", () => {
    expect(
      weekTastiesSummary([
        { name: "You", used: 2, allowance: 4 },
        { name: "Blair", used: 1, allowance: 3 },
      ])
    ).toBe("You 2 of 4 · Blair 1 of 3");
  });
});
