"use server";

// Server Action for Cooking Mode's confirm step (Issue #19). The work is in
// recordCook(); this adds sign-in, cache refreshes and cuisine tagging.
// Errors come back as values, since Next.js hides thrown messages in production.
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { auth } from "@/auth";
import { recordCook, type CookInput, type CookResult } from "@/lib/cook";
import { tagMealCuisines } from "@/lib/meal-cuisine";
import { getOrCreateCat } from "@/lib/cat";
import { drawMissingSprites, spritesForMeals } from "@/lib/dish-sprites";

export async function confirmCook(input: CookInput): Promise<CookResult> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, error: "Please sign in again." };

  const result = await recordCook(userId, input);
  if (!result.ok) return result;

  // The meal is named after the recipe, so Claude can work out its cuisine
  // (Issue #23) and, the first time, draw the dish for the cat (Issue #25).
  after(() => tagMealCuisines(userId, [result.mealId]));
  const meal = { kind: "cooked" as const, name: result.mealName };
  const [sprite] = await spritesForMeals((await getOrCreateCat(userId)).id, [meal]);
  if (!sprite) after(() => drawMissingSprites(userId, [result.mealName]));
  revalidatePath("/pantry");
  revalidatePath("/grocery");
  revalidatePath("/recipes");
  revalidatePath("/cat");
  return { ...result, sprite };
}
