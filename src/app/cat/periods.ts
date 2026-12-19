// Pure helpers for browsing the meal log by Day, Week, Month and Year
// (Issue #22). Dates are calendar dates ("YYYY-MM-DD") with no time zone,
// so all the arithmetic is done in UTC. Weeks start on Monday.
import { addDays, daysBetween } from "./meals";

export const PERIODS = ["list", "day", "week", "month", "year"] as const;
export type Period = (typeof PERIODS)[number];
export type CalendarPeriod = Exclude<Period, "list">;

export const PERIOD_LABELS: Record<Period, string> = {
  list: "List",
  day: "Day",
  week: "Week",
  month: "Month",
  year: "Year",
};

const utc = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && daysBetween(value, value) === 0;
}

/** 0 for Monday through 6 for Sunday. */
export function weekdayIndex(isoDate: string): number {
  return (utc(isoDate).getUTCDay() + 6) % 7;
}

function lastOfMonth(isoDate: string): string {
  const d = utc(isoDate);
  return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}

/** First and last day (inclusive) of the period containing `isoDate`. */
export function periodRange(period: CalendarPeriod, isoDate: string): { from: string; to: string } {
  switch (period) {
    case "day":
      return { from: isoDate, to: isoDate };
    case "week": {
      const from = addDays(isoDate, -weekdayIndex(isoDate));
      return { from, to: addDays(from, 6) };
    }
    case "month":
      return { from: `${isoDate.slice(0, 7)}-01`, to: lastOfMonth(isoDate) };
    case "year":
      return { from: `${isoDate.slice(0, 4)}-01-01`, to: `${isoDate.slice(0, 4)}-12-31` };
  }
}

/** A date in the previous (-1) or next (+1) period. */
export function shiftPeriod(period: CalendarPeriod, isoDate: string, direction: -1 | 1): string {
  const { from } = periodRange(period, isoDate);
  const d = utc(from);
  switch (period) {
    case "day":
      return addDays(isoDate, direction);
    case "week":
      return addDays(from, 7 * direction);
    case "month":
      // From the 1st, so Jan 31 + 1 month is February, not March.
      return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + direction, 1)));
    case "year":
      return `${d.getUTCFullYear() + direction}-01-01`;
  }
}

function fmt(isoDate: string, options: Intl.DateTimeFormatOptions): string {
  return utc(isoDate).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
}

/** The heading for a period, e.g. "Dec 14 – 20, 2026" or "December 2026". */
export function periodTitle(period: CalendarPeriod, isoDate: string): string {
  const { from, to } = periodRange(period, isoDate);
  switch (period) {
    case "day":
      return fmt(isoDate, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    case "week": {
      const sameYear = from.slice(0, 4) === to.slice(0, 4);
      const sameMonth = sameYear && from.slice(0, 7) === to.slice(0, 7);
      if (sameMonth) return `${fmt(from, { month: "short", day: "numeric" })} – ${Number(to.slice(8))}, ${to.slice(0, 4)}`;
      if (sameYear) return `${fmt(from, { month: "short", day: "numeric" })} – ${fmt(to, { month: "short", day: "numeric", year: "numeric" })}`;
      return `${fmt(from, { month: "short", day: "numeric", year: "numeric" })} – ${fmt(to, { month: "short", day: "numeric", year: "numeric" })}`;
    }
    case "month":
      return fmt(isoDate, { month: "long", year: "numeric" });
    case "year":
      return isoDate.slice(0, 4);
  }
}

/** Every date from `from` to `to`, inclusive. */
export function datesBetween(from: string, to: string): string[] {
  const count = (daysBetween(from, to) ?? -1) + 1;
  return Array.from({ length: Math.max(count, 0) }, (_, i) => addDays(from, i));
}

export type MonthCell = { date: string; inMonth: boolean };

/** The month containing `isoDate` as Monday-first weeks, padded with the neighboring months' days. */
export function monthGrid(isoDate: string): MonthCell[][] {
  const { from, to } = periodRange("month", isoDate);
  const start = addDays(from, -weekdayIndex(from));
  const end = addDays(to, 6 - weekdayIndex(to));
  const cells = datesBetween(start, end).map((date) => ({ date, inMonth: date >= from && date <= to }));
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/**
 * The year as GitHub-style columns: each column is a Monday-first week of 7
 * cells, with null for days that fall in the neighboring years. `monthStarts`
 * gives the column where each month begins, for labels.
 */
export function yearGrid(year: number): {
  weeks: (string | null)[][];
  monthStarts: { column: number; label: string }[];
} {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const start = addDays(from, -weekdayIndex(from));
  const end = addDays(to, 6 - weekdayIndex(to));
  const cells = datesBetween(start, end).map((d) => (d >= from && d <= to ? d : null));
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const monthStarts = weeks.flatMap((week, column) => {
    const first = week.find((d) => d?.endsWith("-01"));
    return first ? [{ column, label: fmt(first, { month: "short" }) }] : [];
  });
  return { weeks, monthStarts };
}

export type DayCounts = { cooked: number; out: number };

/** Home-cooked and eaten-out counts per date. */
export function countByDay(meals: { kind: "cooked" | "out"; eatenOn: string }[]): Map<string, DayCounts> {
  const counts = new Map<string, DayCounts>();
  for (const meal of meals) {
    const day = counts.get(meal.eatenOn) ?? { cooked: 0, out: 0 };
    day[meal.kind] += 1;
    counts.set(meal.eatenOn, day);
  }
  return counts;
}

/**
 * The Year view's shade for a day: 0 no meals, 1 all home-cooked, 2 mostly
 * home-cooked, 3 even, 4 mostly eaten out, 5 all eaten out.
 */
export function dayShade(counts: DayCounts | undefined): 0 | 1 | 2 | 3 | 4 | 5 {
  if (!counts || counts.cooked + counts.out === 0) return 0;
  if (counts.out === 0) return 1;
  if (counts.cooked === 0) return 5;
  if (counts.cooked > counts.out) return 2;
  return counts.cooked === counts.out ? 3 : 4;
}

/** A screen-reader label for a day, e.g. "Tue, Dec 15: 1 home-cooked, 1 eaten out". */
export function dayLabel(isoDate: string, counts: DayCounts | undefined): string {
  const date = fmt(isoDate, { weekday: "short", month: "short", day: "numeric" });
  if (!counts || counts.cooked + counts.out === 0) return `${date}: no meals`;
  const parts = [];
  if (counts.cooked) parts.push(`${counts.cooked} home-cooked`);
  if (counts.out) parts.push(`${counts.out} eaten out`);
  return `${date}: ${parts.join(", ")}`;
}

// The cookie holding the browser's time zone (see TimeZoneSync). It lives
// here, not in the client component, because a server component importing a
// value from a "use client" file gets a client reference, not the value.
export const TIME_ZONE_COOKIE = "nekonomi-tz";

/** Today's date in an IANA time zone such as "America/Los_Angeles"; UTC if the zone is missing or unknown. */
export function todayInTimeZone(timeZone: string | undefined, now: Date = new Date()): string {
  try {
    // en-CA formats dates as YYYY-MM-DD.
    const zone = timeZone ? decodeURIComponent(timeZone) : "UTC";
    return new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(now);
  } catch {
    return iso(now);
  }
}
