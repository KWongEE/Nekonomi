"use client";

// The cat, plus when it eats (Issue #25):
// - listen: on the home page, right after a meal is logged there.
// - eatNow: straight away (Cooking Mode's summary).
// - recentMeal: once per meal, if it was logged in the last few minutes (/cat).
import { useCallback, useEffect, useState } from "react";
import type { CatCoat } from "./coats";
import type { ShapeStep } from "./cat-state";
import { CatSprite } from "./CatSprite";
import { MEAL_LOGGED_EVENT, type MealLoggedDetail } from "./meal-events";
import { mealSprite, type DishSprite, type MealSprite } from "./sprites";

// How recent a meal must be for /cat to show the cat eating it.
const RECENT_MS = 5 * 60 * 1000;

type Eating = { meal: MealSprite; id: string };

export function EatingCat({
  name,
  coat,
  shape,
  level,
  scale,
  listen = false,
  eatNow,
  recentMeal,
}: {
  name: string;
  coat: CatCoat;
  shape: ShapeStep;
  level: 0 | 1 | 2 | 3;
  scale?: number;
  listen?: boolean;
  eatNow?: { kind: "cooked" | "out"; sprite: DishSprite | null } | null;
  // loggedAt as an ISO string, which also identifies the meal.
  recentMeal?: { kind: "cooked" | "out"; sprite: DishSprite | null; loggedAt: string } | null;
}) {
  const [eating, setEating] = useState<Eating | null>(() =>
    eatNow ? { meal: mealSprite(eatNow.kind, eatNow.sprite), id: "now" } : null
  );
  const done = useCallback(() => setEating(null), []);

  useEffect(() => {
    if (!listen) return;
    const onLogged = (event: Event) => {
      const { kind, sprite } = (event as CustomEvent<MealLoggedDetail>).detail;
      setEating({ meal: mealSprite(kind, sprite), id: String(Date.now()) });
    };
    window.addEventListener(MEAL_LOGGED_EVENT, onLogged);
    return () => window.removeEventListener(MEAL_LOGGED_EVENT, onLogged);
  }, [listen]);

  useEffect(() => {
    if (!recentMeal) return;
    const key = `nekonomi-ate:${recentMeal.loggedAt}`;
    // Checked after mounting: the time and sessionStorage only exist in the browser.
    const timer = setTimeout(() => {
      const age = Date.now() - new Date(recentMeal.loggedAt).getTime();
      if (age > RECENT_MS || sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
      setEating({ meal: mealSprite(recentMeal.kind, recentMeal.sprite), id: key });
    }, 0);
    return () => clearTimeout(timer);
  }, [recentMeal]);

  return (
    <CatSprite
      name={name}
      coat={coat}
      shape={shape}
      level={level}
      scale={scale}
      eating={eating}
      onDoneEating={done}
    />
  );
}
