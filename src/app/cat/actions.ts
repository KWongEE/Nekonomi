"use server";

// Server Actions for the meal log (Issue #18). Errors are returned as values,
// since Next.js hides thrown error messages in production.
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { after } from "next/server";
import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { meals, users } from "@/db/schema";
import { getHouseholdMemberIds } from "@/lib/household";
import { tagMealCuisines } from "@/lib/meal-cuisine";
import { saveTastieAllowance } from "@/lib/tasties";
import { getOrCreateCat, renameCat, setCatCoat } from "@/lib/cat";
import { drawMissingSprites, spritesForMeals } from "@/lib/dish-sprites";
import { type Cuisine, isCuisine } from "./cuisines";
import type { DishSprite } from "./sprites";
import { daysBetween, validateMeal } from "./meals";
import { TIME_ZONE_COOKIE, todayInTimeZone } from "./periods";

// The sprite the cat eats is the dish's drawing if one is stored already
// (Issue #25); a new name's drawing is made after the response, so it's null.
export type LogMealResult =
  | { ok: true; kind: "cooked" | "out"; sprite: DishSprite | null }
  | { ok: false; error: string };

export async function logMeal(raw: {
  kind: unknown;
  name: unknown;
  eatenOn: unknown;
  today: unknown;
}): Promise<LogMealResult> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, error: "Please sign in again." };

  const checked = validateMeal(raw ?? {});
  if (!checked.ok) return checked;

  const [meal] = await db
    .insert(meals)
    .values({
      userId,
      ...checked.meal,
      // An unnamed meal gives Claude nothing to go on (Issue #23).
      cuisine: checked.meal.name ? null : "Unknown",
    })
    .returning({ id: meals.id });
  if (checked.meal.name) after(() => tagMealCuisines(userId, [meal.id]));
  // The dish's drawing, if the cat has one; otherwise Claude draws it after
  // the response (Issue #25), and this time the cat eats a generic dish.
  const cat = await getOrCreateCat(userId);
  const [sprite] = await spritesForMeals(cat.id, [checked.meal]);
  if (checked.meal.kind === "cooked" && checked.meal.name && !sprite) {
    const name = checked.meal.name;
    after(() => drawMissingSprites(userId, [name]));
  }
  revalidatePath("/cat");
  revalidatePath("/"); // this week's Tasties (Issue #20)
  return { ok: true, kind: checked.meal.kind, sprite };
}

/** Delete a meal. Only the person who logged it can. */
export async function deleteMeal(mealId: string): Promise<{ ok: boolean }> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId || typeof mealId !== "string") return { ok: false };

  const deleted = await db
    .delete(meals)
    .where(and(eq(meals.id, mealId), eq(meals.userId, userId)))
    .returning({ id: meals.id })
    .catch(() => []); // a malformed id isn't a valid uuid: nothing to delete
  revalidatePath("/cat");
  revalidatePath("/");
  return { ok: deleted.length > 0 };
}

/**
 * Change a meal's cuisine (Issue #23). Only the person who logged it can, and
 * Claude never changes it after that.
 */
export async function setMealCuisine(mealId: string, cuisine: string): Promise<{ ok: boolean }> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId || typeof mealId !== "string" || !isCuisine(cuisine)) return { ok: false };

  const updated = await db
    .update(meals)
    .set({ cuisine, cuisineByUser: true })
    .where(and(eq(meals.id, mealId), eq(meals.userId, userId)))
    .returning({ id: meals.id })
    .catch(() => []); // a malformed id isn't a valid uuid: nothing to change
  revalidatePath("/cat");
  return { ok: updated.length > 0 };
}

export type MealLogEntry = {
  id: string;
  kind: (typeof meals.$inferSelect)["kind"];
  name: string | null;
  eatenOn: string;
  cuisine: Cuisine | null;
  // The dish's drawing (Issue #25), or null for a generic dish / takeout box.
  sprite: DishSprite | null;
  loggedBy: string;
  isMine: boolean;
};

/** Meals joined to who logged them; callers add the filter and order. */
function selectMeals() {
  return db
    .select({
      id: meals.id,
      kind: meals.kind,
      name: meals.name,
      eatenOn: meals.eatenOn,
      cuisine: meals.cuisine,
      userId: meals.userId,
      userName: users.name,
      userEmail: users.email,
    })
    .from(meals)
    .innerJoin(users, eq(users.id, meals.userId));
}

type MealRow = Awaited<ReturnType<typeof selectMeals>>[number];

function toEntry(row: MealRow, userId: string): MealLogEntry {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    eatenOn: row.eatenOn,
    cuisine: row.cuisine,
    sprite: null, // filled in by withSprites()
    loggedBy:
      row.userId === userId
        ? "You"
        : (row.userName?.split(" ")[0] ?? row.userEmail?.split("@")[0] ?? "Someone"),
    isMine: row.userId === userId,
  };
}

/** Fills in the drawing the viewer's cat has of each meal's dish (Issue #25). */
async function withSprites(userId: string, entries: MealLogEntry[]): Promise<MealLogEntry[]> {
  if (entries.length === 0) return entries;
  const cat = await getOrCreateCat(userId);
  const sprites = await spritesForMeals(cat.id, entries);
  return entries.map((entry, i) => ({ ...entry, sprite: sprites[i] }));
}

async function viewerIds(userId: string, who: "mine" | "household"): Promise<string[]> {
  return who === "household" ? getHouseholdMemberIds(userId) : [userId];
}

/**
 * Meals newest first: the user's own, or ("household") everyone's in their
 * household. Fetches one extra row so the page knows whether there's more.
 */
export async function getMealLog(
  view: "mine" | "household",
  limit: number
): Promise<{ entries: MealLogEntry[]; hasMore: boolean }> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { entries: [], hasMore: false };

  const safeLimit = Math.min(Math.max(Math.floor(limit) || 0, 1), 1000);
  const userIds = await viewerIds(userId, view);

  const rows = await selectMeals()
    .where(inArray(meals.userId, userIds))
    .orderBy(desc(meals.eatenOn), desc(meals.createdOn))
    .limit(safeLimit + 1);

  return {
    entries: await withSprites(userId, rows.slice(0, safeLimit).map((row) => toEntry(row, userId))),
    hasMore: rows.length > safeLimit,
  };
}

// A year is the longest period the views show.
const MAX_RANGE_DAYS = 366;

/**
 * Meals eaten from `from` to `to` (inclusive, "YYYY-MM-DD"), oldest first, for
 * the Day, Week, Month and Year views (Issue #22).
 */
export async function getMealsBetween(
  who: "mine" | "household",
  from: string,
  to: string
): Promise<MealLogEntry[]> {
  const session = await auth();
  const userId = session?.user?.id;
  const span = daysBetween(from, to);
  if (!userId || span === null || span < 0 || span >= MAX_RANGE_DAYS) return [];

  const rows = await selectMeals()
    .where(
      and(
        inArray(meals.userId, await viewerIds(userId, who)),
        gte(meals.eatenOn, from),
        lte(meals.eatenOn, to)
      )
    )
    .orderBy(asc(meals.eatenOn), asc(meals.createdOn));
  return withSprites(userId, rows.map((row) => toEntry(row, userId)));
}

/**
 * Change the signed-in user's Tasties allowance (Issue #20), from this week
 * on. "This week" is worked out from their time-zone cookie, not sent by the
 * browser.
 */
export async function setTastieAllowance(allowance: unknown): Promise<{ ok: boolean }> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false };

  const today = todayInTimeZone((await cookies()).get(TIME_ZONE_COOKIE)?.value);
  const ok = await saveTastieAllowance(userId, today, allowance);
  if (ok) {
    revalidatePath("/");
    revalidatePath("/cat");
  }
  return { ok };
}

/** Rename the household's cat (Issue #21). Anyone who shares it can. */
export async function setCatName(name: unknown): Promise<{ ok: boolean }> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false };
  const ok = await renameCat(userId, name);
  if (ok) {
    revalidatePath("/");
    revalidatePath("/cat");
  }
  return { ok };
}

/** Change the household's cat's coat (Issue #21). */
export async function changeCatCoat(coat: unknown): Promise<{ ok: boolean }> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false };
  const ok = await setCatCoat(userId, coat);
  if (ok) {
    revalidatePath("/");
    revalidatePath("/cat");
  }
  return { ok };
}
