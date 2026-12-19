import { describe, it, expect } from "vitest";
import {
  countByDay,
  dayLabel,
  dayShade,
  monthGrid,
  periodRange,
  periodTitle,
  shiftPeriod,
  todayInTimeZone,
  weekdayIndex,
  yearGrid,
} from "./periods";

describe("periodRange", () => {
  it("starts weeks on Monday, including weeks that cross a month or year", () => {
    expect(weekdayIndex("2026-12-14")).toBe(0); // a Monday
    expect(periodRange("week", "2026-12-18")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(periodRange("week", "2026-12-14")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(periodRange("week", "2026-12-20")).toEqual({ from: "2026-12-14", to: "2026-12-20" }); // Sunday
    expect(periodRange("week", "2027-01-01")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
  });

  it("knows month lengths and leap years", () => {
    expect(periodRange("month", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(periodRange("month", "2026-02-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(periodRange("year", "2026-06-15")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });
});

describe("shiftPeriod", () => {
  it("moves by one period without skipping short months", () => {
    expect(shiftPeriod("day", "2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftPeriod("week", "2026-12-31", 1)).toBe("2027-01-04");
    expect(shiftPeriod("month", "2026-01-31", 1)).toBe("2026-02-01");
    expect(shiftPeriod("month", "2026-01-15", -1)).toBe("2025-12-01");
    expect(shiftPeriod("year", "2026-07-04", -1)).toBe("2025-01-01");
  });
});

describe("periodTitle", () => {
  it("writes friendly headings", () => {
    expect(periodTitle("day", "2026-12-18")).toBe("Friday, December 18, 2026");
    expect(periodTitle("week", "2026-12-18")).toBe("Dec 14 – 20, 2026");
    expect(periodTitle("week", "2026-12-02")).toBe("Nov 30 – Dec 6, 2026");
    expect(periodTitle("week", "2027-01-01")).toBe("Dec 28, 2026 – Jan 3, 2027");
    expect(periodTitle("month", "2026-12-18")).toBe("December 2026");
    expect(periodTitle("year", "2026-12-18")).toBe("2026");
  });
});

describe("monthGrid", () => {
  it("lays out whole Monday-first weeks around the month", () => {
    const weeks = monthGrid("2026-12-18"); // Dec 1, 2026 is a Tuesday
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toEqual({ date: "2026-11-30", inMonth: false });
    expect(weeks[0][1]).toEqual({ date: "2026-12-01", inMonth: true });
    expect(weeks.at(-1)!.at(-1)).toEqual({ date: "2027-01-03", inMonth: false });
    expect(weeks.flat().filter((c) => c.inMonth)).toHaveLength(31);
  });
});

describe("yearGrid", () => {
  it("covers every day of the year once, in week columns", () => {
    const { weeks, monthStarts } = yearGrid(2028); // a leap year
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks.flat().filter(Boolean)).toHaveLength(366);
    expect(weeks[0].indexOf("2028-01-01")).toBe(5); // Jan 1, 2028 is a Saturday
    expect(monthStarts.map((m) => m.label)).toEqual([
      "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ]);
  });
});

describe("day counts, shades and labels", () => {
  const counts = countByDay([
    { kind: "cooked", eatenOn: "2026-12-15" },
    { kind: "out", eatenOn: "2026-12-15" },
    { kind: "out", eatenOn: "2026-12-16" },
  ]);

  it("counts meals per day", () => {
    expect(counts.get("2026-12-15")).toEqual({ cooked: 1, out: 1 });
    expect(counts.get("2026-12-17")).toBeUndefined();
  });

  it("shades from all home-cooked to all eaten out", () => {
    expect(dayShade(undefined)).toBe(0);
    expect(dayShade({ cooked: 2, out: 0 })).toBe(1);
    expect(dayShade({ cooked: 2, out: 1 })).toBe(2);
    expect(dayShade({ cooked: 1, out: 1 })).toBe(3);
    expect(dayShade({ cooked: 1, out: 2 })).toBe(4);
    expect(dayShade({ cooked: 0, out: 1 })).toBe(5);
  });

  it("labels days for screen readers", () => {
    expect(dayLabel("2026-12-15", counts.get("2026-12-15"))).toBe("Tue, Dec 15: 1 home-cooked, 1 eaten out");
    expect(dayLabel("2026-12-17", undefined)).toBe("Thu, Dec 17: no meals");
  });
});

describe("todayInTimeZone", () => {
  // 03:30 UTC on Dec 19 is still the evening of Dec 18 in California.
  const now = new Date("2026-12-19T03:30:00Z");
  it("uses the given time zone, falling back to UTC", () => {
    expect(todayInTimeZone("America/Los_Angeles", now)).toBe("2026-12-18");
    expect(todayInTimeZone("Asia/Tokyo", now)).toBe("2026-12-19");
    expect(todayInTimeZone("Not/AZone", now)).toBe("2026-12-19");
    expect(todayInTimeZone(undefined, now)).toBe("2026-12-19");
    expect(todayInTimeZone("America%2FLos_Angeles", now)).toBe("2026-12-18"); // URL-encoded
    expect(todayInTimeZone("%E0%A4%A", now)).toBe("2026-12-19"); // broken encoding
  });
});
