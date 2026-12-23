// Reading stored dish sprites (Issue #25). Kept apart from dish-sprites.ts,
// which draws them, so the cat (src/lib/cat.ts) can look sprites up without
// importing the module that imports it.
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { dishSprites } from "@/db/schema";
import { spriteNameKey, type DishSprite } from "@/app/cat/sprites";

/** The stored drawings for some dish names, by name key. Names not drawn (yet) are missing. */
export async function lookupSprites(catId: string, names: string[]): Promise<Map<string, DishSprite>> {
  const keys = [...new Set(names.map(spriteNameKey).filter(Boolean))];
  const found = new Map<string, DishSprite>();
  if (keys.length === 0) return found;
  const rows = await db
    .select({ nameKey: dishSprites.nameKey, sprite: dishSprites.sprite })
    .from(dishSprites)
    .where(and(eq(dishSprites.catId, catId), inArray(dishSprites.nameKey, keys), eq(dishSprites.status, "drawn")));
  for (const row of rows) if (row.sprite) found.set(row.nameKey, row.sprite);
  return found;
}

/**
 * The drawing the cat eats for these meals: the stored drawing of each named
 * home-cooked meal, or null (a generic dish, or a takeout box for meals out).
 */
export async function spritesForMeals<T extends { kind: "cooked" | "out"; name: string | null }>(
  catId: string,
  list: T[]
): Promise<(DishSprite | null)[]> {
  const named = list.filter((m) => m.kind === "cooked" && m.name).map((m) => m.name!);
  const found = await lookupSprites(catId, named);
  return list.map((m) => (m.kind === "cooked" && m.name ? (found.get(spriteNameKey(m.name)) ?? null) : null));
}

