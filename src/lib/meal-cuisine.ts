// Server-only: fills in meals' cuisines with Claude (Issue #23). Runs after
// the response has been sent (via Next.js after()), so logging a meal or
// opening /cat never waits for it.
import { and, count, desc, eq, gt, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { meals } from "@/db/schema";
import { getHouseholdMemberIds } from "@/lib/household";
import { MAX_NAMES_PER_CALL, classifyCuisines } from "@/lib/cuisine-classifier";

// Meals a household can send to Claude in a rolling 24 hours.
export const DAILY_CUISINE_LIMIT = 100;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Work out the cuisine for some of `userId`'s own named meals that don't have
 * one yet: the given `mealIds` (a meal just logged), or otherwise their 10
 * newest (the backfill for meals logged before Issue #23). Each meal is sent
 * to Claude at most once. Never throws; problems go to the server log.
 */
export async function tagMealCuisines(userId: string, mealIds?: string[]): Promise<void> {
  try {
    const memberIds = await getHouseholdMemberIds(userId);
    const [{ used }] = await db
      .select({ used: count() })
      .from(meals)
      .where(
        and(
          inArray(meals.userId, memberIds),
          gt(meals.cuisineCheckedOn, new Date(Date.now() - ONE_DAY_MS))
        )
      );
    const allowance = Math.min(DAILY_CUISINE_LIMIT - used, MAX_NAMES_PER_CALL);
    if (allowance <= 0) return;

    const needsCuisine = and(
      eq(meals.userId, userId),
      isNotNull(meals.name),
      isNull(meals.cuisine),
      isNull(meals.cuisineCheckedOn),
      eq(meals.cuisineByUser, false)
    );
    const candidates = await db
      .select({ id: meals.id })
      .from(meals)
      .where(mealIds ? and(needsCuisine, inArray(meals.id, mealIds)) : needsCuisine)
      .orderBy(desc(meals.createdOn))
      .limit(allowance);
    if (candidates.length === 0) return;

    // Claim them in one statement: only rows still unclaimed come back, so two
    // requests running at once never send the same meal twice.
    const claimed = await db
      .update(meals)
      .set({ cuisineCheckedOn: new Date() })
      .where(and(needsCuisine, inArray(meals.id, candidates.map((c) => c.id))))
      .returning({ id: meals.id, name: meals.name });
    if (claimed.length === 0) return;

    const cuisines = await classifyCuisines(claimed.map((m) => m.name ?? ""));
    await Promise.all(
      claimed.map((meal, i) => {
        const cuisine = cuisines[i];
        if (!cuisine) return null; // stays empty, shown as Unknown
        return db
          .update(meals)
          .set({ cuisine })
          // The person may have picked one while Claude was working.
          .where(and(eq(meals.id, meal.id), eq(meals.cuisineByUser, false), isNull(meals.cuisine)));
      })
    );
  } catch (error) {
    console.error("[meal-cuisine] couldn't tag meals:", error);
  }
}
