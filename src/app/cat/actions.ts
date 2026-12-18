"use server";

// Server Actions for the meal log (Issue #18). Errors are returned as values,
// since Next.js hides thrown error messages in production.
import { revalidatePath } from "next/cache";
import { and, desc, eq, inArray } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { meals, users } from "@/db/schema";
import { getHouseholdMemberIds } from "@/lib/household";
import { validateMeal } from "./meals";

export type LogMealResult = { ok: true } | { ok: false; error: string };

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

  await db.insert(meals).values({ userId, ...checked.meal });
  revalidatePath("/cat");
  return { ok: true };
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
  return { ok: deleted.length > 0 };
}

export type MealLogEntry = {
  id: string;
  kind: (typeof meals.$inferSelect)["kind"];
  name: string | null;
  eatenOn: string;
  loggedBy: string;
  isMine: boolean;
};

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
  const userIds = view === "household" ? await getHouseholdMemberIds(userId) : [userId];

  const rows = await db
    .select({
      id: meals.id,
      kind: meals.kind,
      name: meals.name,
      eatenOn: meals.eatenOn,
      userId: meals.userId,
      userName: users.name,
      userEmail: users.email,
    })
    .from(meals)
    .innerJoin(users, eq(users.id, meals.userId))
    .where(inArray(meals.userId, userIds))
    .orderBy(desc(meals.eatenOn), desc(meals.createdOn))
    .limit(safeLimit + 1);

  return {
    entries: rows.slice(0, safeLimit).map((row) => ({
      id: row.id,
      kind: row.kind,
      name: row.name,
      eatenOn: row.eatenOn,
      loggedBy:
        row.userId === userId
          ? "You"
          : (row.userName?.split(" ")[0] ?? row.userEmail?.split("@")[0] ?? "Someone"),
      isMine: row.userId === userId,
    })),
    hasMore: rows.length > safeLimit,
  };
}
