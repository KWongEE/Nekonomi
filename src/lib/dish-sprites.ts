// Dish sprites (Issue #25) from the database, as plain helpers with no auth()
// or "use server", so the database tests can call them directly. Drawings
// belong to the cat (so a household shares them) and are keyed by the dish
// name with case and spacing ignored.
import { and, count, desc, eq, gt, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { dishSprites, meals } from "@/db/schema";
import { getHouseholdMemberIds } from "@/lib/household";
import { getOrCreateCat } from "@/lib/cat";
import { drawDishSprite } from "@/lib/sprite-drawer";
import { spriteNameKey, type DishSprite } from "@/app/cat/sprites";

export { lookupSprites, spritesForMeals } from "@/lib/sprite-lookup";

// Drawings a household can ask Claude for in a rolling 24 hours.
export const DAILY_SPRITE_LIMIT = 20;
// Older dishes drawn per visit to /cat, after the page is sent.
export const BACKFILL_PER_VISIT = 3;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
// How far back the backfill looks for dishes without a drawing.
const BACKFILL_SCAN = 200;

/**
 * Ask Claude to draw dishes the user's cat hasn't got a drawing of: the given
 * names (a meal just logged), or otherwise the household's newest home-cooked
 * dishes without one (the backfill for meals logged before Issue #25). Each
 * name is sent at most once, within the household's daily limit. Never
 * throws; problems go to the server log. Runs after the response is sent.
 */
export async function drawMissingSprites(userId: string, names?: string[]): Promise<void> {
  try {
    const cat = await getOrCreateCat(userId);

    // Candidate dishes, newest first, with the name as typed for the prompt.
    const candidates = new Map<string, string>();
    if (names) {
      for (const name of names) {
        const key = spriteNameKey(name);
        if (key && !candidates.has(key)) candidates.set(key, name.trim());
      }
    } else {
      const memberIds = await getHouseholdMemberIds(userId);
      const recent = await db
        .select({ name: meals.name })
        .from(meals)
        .where(and(inArray(meals.userId, memberIds), eq(meals.kind, "cooked"), isNotNull(meals.name)))
        .orderBy(desc(meals.createdOn))
        .limit(BACKFILL_SCAN);
      for (const { name } of recent) {
        const key = spriteNameKey(name!);
        if (key && !candidates.has(key)) candidates.set(key, name!.trim());
      }
    }
    if (candidates.size === 0) return;

    // Leave out names that already have a row (drawn, being drawn, or failed).
    const known = await db
      .select({ nameKey: dishSprites.nameKey })
      .from(dishSprites)
      .where(and(eq(dishSprites.catId, cat.id), inArray(dishSprites.nameKey, [...candidates.keys()])));
    for (const { nameKey } of known) candidates.delete(nameKey);
    if (candidates.size === 0) return;

    const [{ used }] = await db
      .select({ used: count() })
      .from(dishSprites)
      .where(and(eq(dishSprites.catId, cat.id), gt(dishSprites.checkedOn, new Date(Date.now() - ONE_DAY_MS))));
    const allowance = Math.min(DAILY_SPRITE_LIMIT - used, names ? candidates.size : BACKFILL_PER_VISIT);
    if (allowance <= 0) return;

    const wanted = [...candidates.keys()].slice(0, allowance);
    // Claim them; a request running at the same time can't claim the same name.
    const claimed = await db
      .insert(dishSprites)
      .values(wanted.map((nameKey) => ({ catId: cat.id, nameKey })))
      .onConflictDoNothing({ target: [dishSprites.catId, dishSprites.nameKey] })
      .returning({ id: dishSprites.id, nameKey: dishSprites.nameKey });

    for (const row of claimed) {
      let sprite: DishSprite | null = null;
      try {
        sprite = await drawDishSprite(candidates.get(row.nameKey)!);
      } catch (error) {
        console.error("[dish-sprites] drawing failed:", error);
      }
      await db
        .update(dishSprites)
        .set(sprite ? { status: "drawn", sprite } : { status: "failed" })
        .where(eq(dishSprites.id, row.id));
    }
  } catch (error) {
    console.error("[dish-sprites] couldn't draw sprites:", error);
  }
}
