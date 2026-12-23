// "A meal was just logged", announced in the browser so the home page's cat
// can eat it (Issue #25) without the log form knowing where the cat is.
import type { DishSprite } from "./sprites";

export const MEAL_LOGGED_EVENT = "nekonomi:meal-logged";
export type MealLoggedDetail = { kind: "cooked" | "out"; sprite: DishSprite | null };

export function announceMealLogged(detail: MealLoggedDetail) {
  window.dispatchEvent(new CustomEvent<MealLoggedDetail>(MEAL_LOGGED_EVENT, { detail }));
}
