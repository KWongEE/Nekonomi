// The Nekonomi cat (Issue #21) from the database, as plain helpers with no
// auth() or "use server", so the database tests can call them directly. The
// cat belongs to the user's household, or to the user while they have none;
// it's created the first time it's needed.
import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { cats, meals, users } from "@/db/schema";
import { getHouseholdMemberIds } from "@/lib/household";
import {
  bowlLevel,
  cleanCatName,
  countShapeWindow,
  isCoat,
  shapeFromCounts,
  shapeWindowStart,
  type ShapeStep,
} from "@/app/cat/cat-state";
import type { CatCoat } from "@/app/cat/coats";
import type { DishSprite } from "@/app/cat/sprites";
import { spritesForMeals } from "@/lib/sprite-lookup";

export type CatRow = typeof cats.$inferSelect;

/** The user's cat: their household's if they're in one, else their own. Made if missing. */
export async function getOrCreateCat(userId: string): Promise<CatRow> {
  const [me] = await db.select({ householdId: users.householdId }).from(users).where(eq(users.id, userId)).limit(1);
  const householdId = me?.householdId ?? null;
  const owner = householdId ? eq(cats.householdId, householdId) : eq(cats.userId, userId);

  const [existing] = await db.select().from(cats).where(owner).limit(1);
  if (existing) return existing;

  // Two requests at once may both get here; the unique owner column keeps one.
  await db
    .insert(cats)
    .values(householdId ? { householdId } : { userId })
    .onConflictDoNothing({ target: householdId ? cats.householdId : cats.userId });
  const [created] = await db.select().from(cats).where(owner).limit(1);
  return created;
}

export type CatView = {
  id: string;
  name: string;
  coat: CatCoat;
  lastFedAt: Date | null;
  level: 0 | 1 | 2 | 3;
  shape: ShapeStep;
  // Meals in the 28 days that set the shape.
  cooked: number;
  out: number;
  // The household's latest meal logged, for the eating animation (Issue #25).
  lastMeal: { kind: "cooked" | "out"; sprite: DishSprite | null; loggedAt: Date } | null;
};

/**
 * Everything the cat looks like right now: its name and coat, hunger from the
 * household's latest meal logged, and shape from their meals eaten in the 28
 * days ending `today` (the viewer's own date).
 */
export async function getCatView(userId: string, today: string, now: Date = new Date()): Promise<CatView> {
  const [cat, memberIds] = await Promise.all([getOrCreateCat(userId), getHouseholdMemberIds(userId)]);

  const [[latest], recent] = await Promise.all([
    db
      .select({ kind: meals.kind, name: meals.name, createdOn: meals.createdOn })
      .from(meals)
      .where(inArray(meals.userId, memberIds))
      .orderBy(desc(meals.createdOn))
      .limit(1),
    db
      .select({ kind: meals.kind, eatenOn: meals.eatenOn })
      .from(meals)
      .where(and(inArray(meals.userId, memberIds), gte(meals.eatenOn, shapeWindowStart(today)), lte(meals.eatenOn, today))),
  ]);

  const lastFedAt = latest?.createdOn ?? null;
  const [sprite] = latest ? await spritesForMeals(cat.id, [latest]) : [null];
  const { cooked, out } = countShapeWindow(recent, today);
  return {
    id: cat.id,
    name: cat.name,
    coat: cat.coat,
    lastFedAt,
    level: bowlLevel(lastFedAt, now),
    shape: shapeFromCounts(cooked, out),
    cooked,
    out,
    lastMeal: latest ? { kind: latest.kind, sprite, loggedAt: latest.createdOn } : null,
  };
}

/** Rename the user's cat. Anyone who shares it can. */
export async function renameCat(userId: string, value: unknown): Promise<boolean> {
  const name = cleanCatName(value);
  if (!name) return false;
  const cat = await getOrCreateCat(userId);
  await db.update(cats).set({ name }).where(eq(cats.id, cat.id));
  return true;
}

/** Change the user's cat's coat. Anyone who shares it can. */
export async function setCatCoat(userId: string, value: unknown): Promise<boolean> {
  if (!isCoat(value)) return false;
  const cat = await getOrCreateCat(userId);
  await db.update(cats).set({ coat: value }).where(eq(cats.id, cat.id));
  return true;
}
