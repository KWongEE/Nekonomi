// Nekonomi Wrapped (Issue #24) from the database: a plain helper with no
// auth() or "use server", so the database tests can call it directly. The
// statistics are the user's own meals; only the cat's journey uses the
// household's, since the cat is shared.
import { and, asc, gte, inArray, eq, lte, min } from "drizzle-orm";
import { db } from "@/db";
import { meals, tastieAllowances } from "@/db/schema";
import { getHouseholdMemberIds } from "@/lib/household";
import { getOrCreateCat } from "@/lib/cat";
import { spritesForMeals } from "@/lib/sprite-lookup";
import { addDays } from "@/app/cat/meals";
import { shapeWindowStart } from "@/app/cat/cat-state";
import { buildWrapped, wrappedYears, type Wrapped } from "@/app/cat/wrapped";
import type { CatCoat } from "@/app/cat/coats";
import type { DishSprite } from "@/app/cat/sprites";

export type WrappedView = {
  // Every year that can be opened, for the year picker.
  years: number[];
  // Null when `year` isn't one of them ("Nothing here").
  wrapped: Wrapped | null;
  cat: { name: string; coat: CatCoat };
  // The drawing of the favorite home-cooked meal, if the cat has one (Issue #25).
  favoriteSprite: DishSprite | null;
};

/** The years the user can open Wrapped for, from their first meal's year. */
export async function getWrappedYears(userId: string, today: string): Promise<number[]> {
  const [first] = await db.select({ eatenOn: min(meals.eatenOn) }).from(meals).where(eq(meals.userId, userId));
  return wrappedYears(first?.eatenOn ?? null, today);
}

/** The user's Wrapped for `year`, as of `today` in their time zone. */
export async function getWrapped(userId: string, year: number, today: string): Promise<WrappedView> {
  const [years, cat] = await Promise.all([getWrappedYears(userId, today), getOrCreateCat(userId)]);
  const view: WrappedView = { years, wrapped: null, cat: { name: cat.name, coat: cat.coat }, favoriteSprite: null };
  if (!years.includes(year)) return view;

  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const memberIds = await getHouseholdMemberIds(userId);

  const [mine, allowances, household] = await Promise.all([
    // The year, plus the next year's first week for a week starting in late December.
    db
      .select({ kind: meals.kind, name: meals.name, eatenOn: meals.eatenOn, cuisine: meals.cuisine })
      .from(meals)
      .where(and(eq(meals.userId, userId), gte(meals.eatenOn, from), lte(meals.eatenOn, addDays(to, 6)))),
    db
      .select({ weekStart: tastieAllowances.weekStart, allowance: tastieAllowances.allowance })
      .from(tastieAllowances)
      .where(and(eq(tastieAllowances.userId, userId), lte(tastieAllowances.weekStart, to)))
      .orderBy(asc(tastieAllowances.weekStart)),
    // The cat's shape on January 1 looks back 28 days into December.
    db
      .select({ kind: meals.kind, eatenOn: meals.eatenOn })
      .from(meals)
      .where(and(inArray(meals.userId, memberIds), gte(meals.eatenOn, shapeWindowStart(from)), lte(meals.eatenOn, to))),
  ]);

  const wrapped = buildWrapped({ year, today, meals: mine, allowances, householdMeals: household });
  view.wrapped = wrapped;
  if (wrapped.favoriteCooked) {
    [view.favoriteSprite] = await spritesForMeals(cat.id, [{ kind: "cooked", name: wrapped.favoriteCooked.name }]);
  }
  return view;
}
