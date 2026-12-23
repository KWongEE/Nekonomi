// The cat as it was at the end of a past day (Issue #26), for the meal log's
// Day view. A plain helper with no auth() or "use server", so the database
// tests can call it directly. It reuses the live cat's pure hunger and shape
// functions (Issue #21), given that day's midnight instead of now.
import { and, count, eq, gte, inArray, lt, lte, max, min } from "drizzle-orm";
import { db } from "@/db";
import { meals } from "@/db/schema";
import { getHouseholdMemberIds } from "@/lib/household";
import { getCatView, getOrCreateCat } from "@/lib/cat";
import { bowlLevel, countShapeWindow, shapeFromCounts, shapeWindowStart, type ShapeStep } from "@/app/cat/cat-state";
import type { CatCoat } from "@/app/cat/coats";
import { todayInTimeZone } from "@/app/cat/periods";
import { endOfDayIn } from "@/app/cat/zoned-time";

export type PastCatView =
  // A day that hasn't happened yet: no cat.
  | { state: "future" }
  // Before the household's first meal: nothing to show yet.
  | { state: "before-first-meal" }
  | {
      state: "cat";
      // Today shows the cat as it is now; past days as it was at midnight.
      isToday: boolean;
      name: string;
      coat: CatCoat;
      level: 0 | 1 | 2 | 3;
      shape: ShapeStep;
      // Meals the household ate on that day (by the date eaten, not when they
      // were logged), for "Fed 3 times".
      fedCount: number;
    };

/**
 * How the user's cat looked at the end of `date` ("YYYY-MM-DD") in their time
 * zone: shape from the household's meals eaten in the 28 days up to that day,
 * hunger from the latest meal logged before midnight at the end of it. Uses
 * the cat's current name and coat.
 */
export async function getPastCatView(
  userId: string,
  date: string,
  timeZone: string | undefined,
  now: Date = new Date()
): Promise<PastCatView> {
  const today = todayInTimeZone(timeZone, now);
  if (date > today) return { state: "future" };

  const memberIds = await getHouseholdMemberIds(userId);
  const household = inArray(meals.userId, memberIds);

  const [[first], [fed]] = await Promise.all([
    db.select({ eatenOn: min(meals.eatenOn) }).from(meals).where(household),
    db.select({ n: count() }).from(meals).where(and(household, eq(meals.eatenOn, date))),
  ]);
  if (!first?.eatenOn || date < first.eatenOn) return { state: "before-first-meal" };

  if (date === today) {
    const live = await getCatView(userId, today, now);
    return { state: "cat", isToday: true, name: live.name, coat: live.coat, level: live.level, shape: live.shape, fedCount: fed.n };
  }

  const midnight = endOfDayIn(date, timeZone);
  const [cat, [latest], recent] = await Promise.all([
    getOrCreateCat(userId),
    // Meals logged after that midnight hadn't fed the cat yet, even if they
    // were eaten that day.
    db.select({ at: max(meals.createdOn) }).from(meals).where(and(household, lt(meals.createdOn, midnight))),
    db
      .select({ kind: meals.kind, eatenOn: meals.eatenOn })
      .from(meals)
      .where(and(household, gte(meals.eatenOn, shapeWindowStart(date)), lte(meals.eatenOn, date))),
  ]);

  const { cooked, out } = countShapeWindow(recent, date);
  return {
    state: "cat",
    isToday: false,
    name: cat.name,
    coat: cat.coat,
    level: bowlLevel(latest?.at ?? null, midnight),
    shape: shapeFromCounts(cooked, out),
    fedCount: fed.n,
  };
}
