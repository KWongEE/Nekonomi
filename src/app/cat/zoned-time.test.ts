import { describe, it, expect } from "vitest";
import { bowlLevel, shapeOn } from "./cat-state";
import { endOfDayIn, startOfDayIn } from "./zoned-time";

describe("startOfDayIn and endOfDayIn", () => {
  it("uses the zone's offset on an ordinary day", () => {
    // Los Angeles is UTC-8 in December.
    expect(startOfDayIn("2026-12-23", "America/Los_Angeles").toISOString()).toBe("2026-12-23T08:00:00.000Z");
    expect(endOfDayIn("2026-12-23", "America/Los_Angeles").toISOString()).toBe("2026-12-24T08:00:00.000Z");
    // Tokyo is UTC+9.
    expect(endOfDayIn("2026-12-23", "Asia/Tokyo").toISOString()).toBe("2026-12-23T15:00:00.000Z");
  });

  it("handles the spring-forward day (23 hours long)", () => {
    // Clocks jump 2:00 → 3:00 on 2026-03-08 in Los Angeles: PST before, PDT after.
    expect(startOfDayIn("2026-03-08", "America/Los_Angeles").toISOString()).toBe("2026-03-08T08:00:00.000Z");
    expect(endOfDayIn("2026-03-08", "America/Los_Angeles").toISOString()).toBe("2026-03-09T07:00:00.000Z");
  });

  it("handles the fall-back day (25 hours long)", () => {
    // Clocks go 2:00 → 1:00 on 2026-11-01 in Los Angeles: PDT before, PST after.
    expect(startOfDayIn("2026-11-01", "America/Los_Angeles").toISOString()).toBe("2026-11-01T07:00:00.000Z");
    expect(endOfDayIn("2026-11-01", "America/Los_Angeles").toISOString()).toBe("2026-11-02T08:00:00.000Z");
  });

  it("handles zones with half-hour offsets", () => {
    // India is UTC+5:30.
    expect(endOfDayIn("2026-12-23", "Asia/Kolkata").toISOString()).toBe("2026-12-23T18:30:00.000Z");
  });

  it("reads a URL-encoded zone from the cookie", () => {
    expect(endOfDayIn("2026-12-23", "America%2FLos_Angeles").toISOString()).toBe("2026-12-24T08:00:00.000Z");
  });

  it("falls back to UTC for a missing or unknown zone", () => {
    expect(endOfDayIn("2026-12-23", undefined).toISOString()).toBe("2026-12-24T00:00:00.000Z");
    expect(endOfDayIn("2026-12-23", "Not/A_Zone").toISOString()).toBe("2026-12-24T00:00:00.000Z");
  });
});

describe("the cat on a past day", () => {
  // The same pure functions as the live cat, given that day's end as "now".
  it("is hungry at midnight when the last meal was logged 2 days before", () => {
    const end = endOfDayIn("2026-12-10", "UTC");
    expect(bowlLevel(new Date("2026-12-08T23:00:00Z"), end)).toBe(0);
    expect(bowlLevel(new Date("2026-12-10T20:00:00Z"), end)).toBe(3);
  });

  it("takes its shape from the 28 days up to that day, not today", () => {
    const meals = Array.from({ length: 6 }, (_, i) => ({ kind: "out" as const, eatenOn: `2026-11-0${i + 1}` }));
    expect(shapeOn(meals, "2026-11-10")).toBe(4); // all out: a Bao back then
    expect(shapeOn(meals, "2026-12-23")).toBe(2); // aged out by now: too few meals
  });
});
