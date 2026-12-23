// Cooking Mode's confirm step (Issue #19), as a plain DB pipeline: no
// "use server", auth() or revalidatePath, so the database tests can call it
// directly. The thin wrapper is confirmCook() in src/app/recipes/cook-actions.ts.
//
// Everything happens in one transaction: pantry changes, grocery-list
// additions and the meal log entry all land together, or not at all. The
// household's pantry rows are locked (FOR UPDATE) while it runs, so two
// people confirming at once can't overwrite each other's changes.
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { groceryList, ingredients, meals, pantry, recipeIngredients, recipes } from "@/db/schema";
import { getHouseholdMemberIds } from "@/lib/household";
import { validateMeal, MEAL_NAME_MAX } from "@/app/cat/meals";
import type { DishSprite } from "@/app/cat/sprites";
import {
  pantryChange,
  parseAmount,
  parseMultiplier,
  planRow,
  summarizeCook,
  type CookOutcome,
  type RowAnswer,
  type RowChoice,
} from "@/app/recipes/cooking";

/** One review row as the browser sends it. */
export type CookRowInput = {
  recipeIngredientId: string;
  // The amount used, in the recipe's unit; null when the recipe gives none.
  used: number | string | null;
  // Only for rows the app asked about.
  choice?: RowChoice | null;
  left?: number | string | null;
  leftUnit?: string | null;
  addToGrocery?: boolean;
};

export type CookInput = {
  recipeId: string;
  multiplier: number | string;
  eatenOn: string;
  today: string;
  rows: CookRowInput[];
};

export type CookResult =
  // sprite: the recipe's drawing, if one is stored already (Issue #25).
  | { ok: true; mealId: string; mealName: string; summary: string; addedToGrocery: boolean; sprite: DishSprite | null }
  | { ok: false; error: string };

const CHOICES: readonly RowChoice[] = ["gone", "some", "unchanged"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PANTRY_CHANGED =
  "Your pantry changed while you were cooking. Check the list again and confirm.";

/** A recipe ingredient with the household's pantry item for it, for the cook page. */
export type CookIngredient = {
  id: string;
  name: string;
  quantity: string | null;
  unit: string | null;
  optional: boolean;
  pantry: { quantity: string | null; unit: string | null } | null;
};

/**
 * The recipe and what the household's pantry holds of each ingredient, or null
 * if the recipe isn't the household's. Picks the same pantry row as
 * recordCook() when a household has an ingredient twice.
 */
export async function loadCook(userId: string, recipeId: string) {
  if (!UUID.test(recipeId)) return null;
  const memberIds = await getHouseholdMemberIds(userId);
  const [recipe] = await db
    .select({ id: recipes.id, name: recipes.name, instructions: recipes.instructions })
    .from(recipes)
    .where(and(eq(recipes.id, recipeId), inArray(recipes.userId, memberIds)))
    .limit(1);
  if (!recipe) return null;

  const rows = await db
    .select({
      id: recipeIngredients.id,
      ingredientId: recipeIngredients.ingredientId,
      name: ingredients.name,
      quantity: recipeIngredients.quantity,
      unit: recipeIngredients.unit,
      optional: recipeIngredients.optional,
    })
    .from(recipeIngredients)
    .innerJoin(ingredients, eq(recipeIngredients.ingredientId, ingredients.id))
    .where(eq(recipeIngredients.recipeId, recipe.id))
    .orderBy(asc(ingredients.name), asc(recipeIngredients.id));

  const pantryRows =
    rows.length === 0
      ? []
      : await db
          .select({ ingredientId: pantry.ingredientId, quantity: pantry.quantity, unit: pantry.unit })
          .from(pantry)
          .where(and(inArray(pantry.userId, memberIds), inArray(pantry.ingredientId, rows.map((r) => r.ingredientId))))
          .orderBy(asc(pantry.updatedOn), asc(pantry.id));
  const held = new Map<string, { quantity: string | null; unit: string | null }>();
  for (const p of pantryRows) if (!held.has(p.ingredientId)) held.set(p.ingredientId, { quantity: p.quantity, unit: p.unit });

  const items: CookIngredient[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    quantity: r.quantity,
    unit: r.unit,
    optional: r.optional === 1,
    pantry: held.get(r.ingredientId) ?? null,
  }));
  return { recipe, ingredients: items };
}

/** Thrown inside the transaction to roll it back with a message for the cook. */
class CookError extends Error {}

export async function recordCook(userId: string, raw: CookInput, serverNow: Date = new Date()): Promise<CookResult> {
  const multiplier = parseMultiplier(raw?.multiplier);
  if (multiplier === null) return { ok: false, error: "Pick a multiplier from ¼× to 10×." };

  const date = validateMeal({ kind: "cooked", name: null, eatenOn: raw.eatenOn, today: raw.today }, serverNow);
  if (!date.ok) return date;

  if (typeof raw.recipeId !== "string" || !UUID.test(raw.recipeId) || !Array.isArray(raw.rows)) {
    return { ok: false, error: "Recipe not found." };
  }

  const memberIds = await getHouseholdMemberIds(userId);
  const [recipe] = await db
    .select({ id: recipes.id, name: recipes.name })
    .from(recipes)
    .where(and(eq(recipes.id, raw.recipeId), inArray(recipes.userId, memberIds)))
    .limit(1);
  if (!recipe) return { ok: false, error: "Recipe not found." };

  const recipeRows = await db
    .select({
      id: recipeIngredients.id,
      ingredientId: recipeIngredients.ingredientId,
      name: ingredients.name,
      unit: recipeIngredients.unit,
    })
    .from(recipeIngredients)
    .innerJoin(ingredients, eq(recipeIngredients.ingredientId, ingredients.id))
    .where(eq(recipeIngredients.recipeId, recipe.id))
    .orderBy(asc(ingredients.name), asc(recipeIngredients.id));

  // Every recipe ingredient needs a row from the browser, and nothing else.
  const inputs = new Map<string, CookRowInput>();
  for (const row of raw.rows) {
    if (typeof row?.recipeIngredientId === "string") inputs.set(row.recipeIngredientId, row);
  }
  if (inputs.size !== recipeRows.length || recipeRows.some((r) => !inputs.has(r.id))) {
    return { ok: false, error: "This recipe changed. Reload the page and try again." };
  }

  // Check the amounts before touching the database.
  const parsed = recipeRows.map((r) => {
    const input = inputs.get(r.id)!;
    const used = input.used === null || input.used === "" ? null : parseAmount(input.used);
    const choice = input.choice && CHOICES.includes(input.choice) ? input.choice : null;
    const left = choice === "some" ? parseAmount(input.left) : null;
    return { ...r, input, used, choice, left, badUsed: input.used !== null && input.used !== "" && used === null };
  });
  const bad = parsed.find((p) => p.badUsed || (p.choice === "some" && p.left === null));
  if (bad) return { ok: false, error: `Check the amount for ${bad.name}.` };

  try {
    return await db.transaction(async (tx) => {
      // The household's pantry rows for these ingredients, locked until commit.
      // If a member has the same ingredient twice (from before households
      // merged), the oldest row is the one used.
      const ingredientIds = [...new Set(recipeRows.map((r) => r.ingredientId))];
      const pantryRows = await tx
        .select()
        .from(pantry)
        .where(and(inArray(pantry.userId, memberIds), inArray(pantry.ingredientId, ingredientIds)))
        .orderBy(asc(pantry.updatedOn), asc(pantry.id))
        .for("update");
      const current = new Map<string, (typeof pantryRows)[number]>();
      for (const row of pantryRows) if (!current.has(row.ingredientId)) current.set(row.ingredientId, row);

      const pending = await tx
        .select({ ingredientId: groceryList.ingredientId })
        .from(groceryList)
        .where(and(inArray(groceryList.userId, memberIds), eq(groceryList.status, "pending")));
      const onGroceryList = new Set(pending.map((p) => p.ingredientId));

      const outcomes: CookOutcome[] = [];
      for (const p of parsed) {
        // Re-read from the map: a recipe can list the same ingredient twice,
        // and the second row sees what the first one left.
        const row = current.get(p.ingredientId) ?? null;
        const plan = planRow(p.used, p.unit, row);
        const answer: RowAnswer | null = p.choice
          ? { choice: p.choice, left: p.left, leftUnit: p.input.leftUnit ?? null }
          : null;
        const change = pantryChange(plan, row, answer);
        // The browser didn't ask about this row, but the pantry now needs an answer.
        if (change === null) throw new CookError(PANTRY_CHANGED);

        if (change.kind === "set" && row) {
          const quantity = change.quantity.toFixed(2);
          await tx
            .update(pantry)
            .set({ quantity, unit: change.unit, updatedOn: serverNow })
            .where(eq(pantry.id, row.id));
          current.set(p.ingredientId, { ...row, quantity, unit: change.unit });
        } else if (change.kind === "remove" && row) {
          await tx.delete(pantry).where(eq(pantry.id, row.id));
          current.delete(p.ingredientId);
        }

        let addedToGrocery = false;
        if (change.kind === "remove" && p.input.addToGrocery === true && !onGroceryList.has(p.ingredientId)) {
          await tx.insert(groceryList).values({ userId, ingredientId: p.ingredientId });
          onGroceryList.add(p.ingredientId);
          addedToGrocery = true;
        }

        outcomes.push({ name: p.name, used: p.used, usedUnit: p.unit, change: change.kind, addedToGrocery });
      }

      const [meal] = await tx
        .insert(meals)
        .values({
          userId,
          kind: "cooked",
          name: recipe.name.slice(0, MEAL_NAME_MAX),
          eatenOn: date.meal.eatenOn,
          recipeId: recipe.id,
          multiplier: multiplier.toFixed(2),
        })
        .returning({ id: meals.id });

      return {
        ok: true as const,
        mealId: meal.id,
        mealName: recipe.name.slice(0, MEAL_NAME_MAX),
        summary: summarizeCook(outcomes),
        addedToGrocery: outcomes.some((o) => o.addedToGrocery),
        sprite: null,
      };
    });
  } catch (error) {
    if (error instanceof CookError) return { ok: false, error: error.message };
    throw error;
  }
}
