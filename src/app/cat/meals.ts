// Pure helpers for the meal log (Issue #18). No database or auth here, so
// this is safe to import from client components and is unit-tested directly.
import type { MealKind } from "@/db/schema";

export const MEAL_KINDS: readonly MealKind[] = ["cooked", "out"];
export const MEAL_NAME_MAX = 100;
// How far back a meal can be logged, in days before today.
export const MAX_DAYS_BACK = 7;
// Meals shown per "page" of the log.
export const MEAL_LOG_PAGE = 30;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** A calendar date like "2026-12-18" as a UTC midnight timestamp, or null if invalid. */
function parseIsoDate(value: string): number | null {
  if (!ISO_DATE.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  // Date.parse rolls "2026-02-31" over to March, so check it round-trips.
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) return null;
  return time;
}

/** Whole days from `from` to `to` (both "YYYY-MM-DD"). */
export function daysBetween(from: string, to: string): number | null {
  const a = parseIsoDate(from);
  const b = parseIsoDate(to);
  return a === null || b === null ? null : Math.round((b - a) / DAY_MS);
}

/** The date `days` before `isoDate`, e.g. ("2026-03-01", 1) → "2026-02-28". */
export function addDays(isoDate: string, days: number): string {
  const time = parseIsoDate(isoDate);
  if (time === null) throw new Error(`Not a date: ${isoDate}`);
  return new Date(time + days * DAY_MS).toISOString().slice(0, 10);
}

/** Today's date in the browser's own time zone, as "YYYY-MM-DD". */
export function localToday(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export type DateOption = { value: string; label: string };

/** Today, Yesterday, then weekday names, using the browser's own calendar. */
export function dateOptions(today: string): DateOption[] {
  return Array.from({ length: MAX_DAYS_BACK + 1 }, (_, daysAgo) => {
    const value = addDays(today, -daysAgo);
    const label =
      daysAgo === 0
        ? "Today"
        : daysAgo === 1
          ? "Yesterday"
          : new Date(`${value}T00:00:00Z`).toLocaleDateString("en-US", {
              weekday: "long",
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            });
    return { value, label };
  });
}

export type MealInput = { kind: MealKind; name: string | null; eatenOn: string };

/**
 * Check a meal sent from the browser. `today` is the browser's own date; it's
 * trusted only within a day of the server's UTC date (time zones span about
 * ±14 hours), so nobody can log meals far in the future or past.
 */
export function validateMeal(
  raw: { kind?: unknown; name?: unknown; eatenOn?: unknown; today?: unknown },
  serverNow: Date = new Date()
): { ok: true; meal: MealInput } | { ok: false; error: string } {
  if (typeof raw.kind !== "string" || !MEAL_KINDS.includes(raw.kind as MealKind)) {
    return { ok: false, error: "Choose whether you cooked or ate out." };
  }

  const name = typeof raw.name === "string" ? raw.name.trim().replace(/\s+/g, " ") : "";
  if (name.length > MEAL_NAME_MAX) {
    return { ok: false, error: `Keep the meal name under ${MEAL_NAME_MAX} characters.` };
  }

  if (typeof raw.today !== "string" || typeof raw.eatenOn !== "string") {
    return { ok: false, error: "Pick a date for the meal." };
  }
  const serverToday = serverNow.toISOString().slice(0, 10);
  const clockSkew = daysBetween(serverToday, raw.today);
  if (clockSkew === null || Math.abs(clockSkew) > 1) {
    return { ok: false, error: "Your device's date looks wrong. Check it and try again." };
  }
  const daysAgo = daysBetween(raw.eatenOn, raw.today);
  if (daysAgo === null || daysAgo < 0 || daysAgo > MAX_DAYS_BACK) {
    return { ok: false, error: `Meals can be logged for today or up to ${MAX_DAYS_BACK} days back.` };
  }

  return { ok: true, meal: { kind: raw.kind as MealKind, name: name || null, eatenOn: raw.eatenOn } };
}

/** What the log shows for a meal: its name, or a default for its kind. */
export function mealDisplayName(kind: MealKind, name: string | null): string {
  if (name) return name;
  return kind === "out" ? "Meal out" : "Home-cooked meal";
}

/**
 * A meal's date for the log, e.g. "Fri, Dec 18", with the year added when it
 * isn't `currentYear`. Formatted in UTC because the date has no time zone.
 */
export function formatMealDate(isoDate: string, currentYear: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(date.getUTCFullYear() !== currentYear && { year: "numeric" }),
    timeZone: "UTC",
  });
}
