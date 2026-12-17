"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/db";
import { ingredients, pantry } from "@/db/schema";
import type { IngredientCategory } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { getHouseholdMemberIds } from "@/lib/household";
import { upsertPantryItem } from "@/lib/pantry";

// ─── Add a pantry item ────────────────────────────────────
export async function addPantryItem(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not authenticated");

  const name = (formData.get("name") as string)?.trim().toLowerCase();
  const quantity = formData.get("quantity") as string | null;
  const unit = formData.get("unit") as string | null;
  const category = (formData.get("category") as IngredientCategory) ?? "other";

  if (!name) throw new Error("Ingredient name is required");

  // Already in the household's pantry → left as is, just refresh the page
  await upsertPantryItem({
    userId: session.user.id,
    memberIds: await getHouseholdMemberIds(session.user.id),
    name,
    category,
    quantity: quantity || null,
    unit: unit || null,
    updateExisting: false,
  });

  revalidatePath("/pantry");
}

// ─── Get pantry items for the current user's household ────
export async function getPantryItems() {
  const session = await auth();
  if (!session?.user?.id) return [];

  const memberIds = await getHouseholdMemberIds(session.user.id);

  const items = await db
    .select({
      pantryId: pantry.id,
      ingredientId: ingredients.id,
      name: ingredients.name,
      category: ingredients.category,
      quantity: pantry.quantity,
      unit: pantry.unit,
      updatedOn: pantry.updatedOn,
    })
    .from(pantry)
    .innerJoin(ingredients, eq(pantry.ingredientId, ingredients.id))
    .where(inArray(pantry.userId, memberIds))
    .orderBy(ingredients.name);

  return items;
}

// ─── Remove a pantry item — any household member can remove any item ───
export async function removePantryItem(pantryId: string) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not authenticated");

  const memberIds = await getHouseholdMemberIds(session.user.id);
  await db
    .delete(pantry)
    .where(and(eq(pantry.id, pantryId), inArray(pantry.userId, memberIds)));

  revalidatePath("/pantry");
}
