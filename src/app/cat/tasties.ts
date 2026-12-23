// Pure helpers for Tasties, the weekly eating-out allowance (Issue #20). No
// database or auth here, so it's safe in client components and unit-tested
// directly. Weeks are Monday to Sunday, on the user's own calendar dates.
import { periodRange } from "./periods";

export const DEFAULT_TASTIES = 4;
export const MIN_TASTIES = 0;
export const MAX_TASTIES = 21;

/** The Monday of the week containing `isoDate`. */
export function weekStartOf(isoDate: string): string {
  return periodRange("week", isoDate).from;
}

export type AllowanceChange = { weekStart: string; allowance: number };

/**
 * The allowance for the week starting `weekStart`: the latest change that took
 * effect on or before it, or the default when there's none.
 */
export function allowanceForWeek(history: AllowanceChange[], weekStart: string): number {
  let best: AllowanceChange | null = null;
  for (const change of history) {
    if (change.weekStart <= weekStart && (!best || change.weekStart > best.weekStart)) best = change;
  }
  return best?.allowance ?? DEFAULT_TASTIES;
}

/** Meals out per week, keyed by each week's Monday. Home-cooked meals never count. */
export function tastiesByWeek(meals: { kind: "cooked" | "out"; eatenOn: string }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const meal of meals) {
    if (meal.kind !== "out") continue;
    const week = weekStartOf(meal.eatenOn);
    counts.set(week, (counts.get(week) ?? 0) + 1);
  }
  return counts;
}

/** A whole number from 0 to 21, or null. */
export function parseAllowance(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isInteger(n) && n >= MIN_TASTIES && n <= MAX_TASTIES ? n : null;
}

/** "2 of 4 Tasties", "1 of 1 Tastie". Over the allowance shows the real count: "5 of 4 Tasties". */
export function tastiesText(used: number, allowance: number): string {
  return `${used} of ${allowance} ${allowance === 1 ? "Tastie" : "Tasties"}`;
}

/**
 * One token per Tastie: used ones first, then unused. Going over adds more
 * used tokens, styled the same; nothing marks it as a problem.
 */
export function tastieTokens(used: number, allowance: number): boolean[] {
  return Array.from({ length: Math.max(used, allowance) }, (_, i) => i < used);
}

/**
 * A week's Tasties for the meal log's headers: "2 of 4 Tasties" for one
 * person, or each member's count in Household mode, "You 2 of 4 · Blair 1 of 3".
 */
export function weekTastiesSummary(people: { name: string; used: number; allowance: number }[]): string {
  if (people.length === 1) return tastiesText(people[0].used, people[0].allowance);
  return people.map((p) => `${p.name} ${p.used} of ${p.allowance}`).join(" · ");
}
