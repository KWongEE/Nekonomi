// Plain DB helper (no "use server"/auth()), shared by the manual add form and
// the photo-scan save so both follow the same rules: get-or-create the global
// ingredient, and treat the pantry as one list for the whole household.
import { db } from "@/db";
import { ingredients, pantry } from "@/db/schema";
import type { IngredientCategory } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";

export type PantryWriteResult = "added" | "updated" | "unchanged";

export async function upsertPantryItem(opts: {
  userId: string;
  memberIds: string[];
  name: string;
  category: IngredientCategory;
  quantity: string | null;
  unit: string | null;
  // When the household already has this ingredient: false leaves the row
  // alone (manual add's behavior); true overwrites quantity/unit with the
  // new values where they're given.
  updateExisting: boolean;
}): Promise<PantryWriteResult> {
  const { userId, memberIds, name, category, quantity, unit, updateExisting } = opts;

  // Upsert the ingredient (insert if name doesn't exist yet)
  const [ingredient] = await db
    .insert(ingredients)
    .values({ name, category })
    .onConflictDoUpdate({ target: ingredients.name, set: { category } })
    .returning();

  // Check if anyone in the household already has this ingredient in the pantry
  const [existing] = await db
    .select()
    .from(pantry)
    .where(and(inArray(pantry.userId, memberIds), eq(pantry.ingredientId, ingredient.id)))
    .limit(1);

  if (existing) {
    if (!updateExisting || (quantity === null && unit === null)) return "unchanged";
    // Only overwrite the fields that were given; a blank one keeps its old value.
    const changes: Partial<typeof pantry.$inferInsert> = { updatedOn: new Date() };
    if (quantity !== null) changes.quantity = quantity;
    if (unit !== null) changes.unit = unit;
    await db.update(pantry).set(changes).where(eq(pantry.id, existing.id));
    return "updated";
  }

  await db.insert(pantry).values({ userId, ingredientId: ingredient.id, quantity, unit });
  return "added";
}
