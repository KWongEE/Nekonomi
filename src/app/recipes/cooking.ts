// Pure logic for Cooking Mode (Issue #19): scaling a recipe, deciding what a
// cook does to each pantry item, and the summary afterwards. Both the browser
// (to show the review list) and the server (to apply it, against the pantry as
// it is at the moment of confirming) use these same functions.
import { convertAmount, formatQuantity, roundAmount } from "@/lib/units";

export const MULTIPLIER_MIN = 0.25;
export const MULTIPLIER_MAX = 10;
export const MULTIPLIER_PRESETS = [0.5, 1, 2] as const;
// numeric(10, 2) in the database.
export const AMOUNT_MAX = 99_999_999;

export type PantryItem = { quantity: string | null; unit: string | null };

/** For rows the app can't work out itself. */
export type RowChoice = "gone" | "some" | "unchanged";

/**
 * What a review row needs, given the amount used (in the recipe's unit;
 * null when the recipe gives none) and the household's pantry item:
 * - absent: not in the pantry, nothing to take out.
 * - unused: the amount used is 0, so the pantry is left alone.
 * - auto: same unit family, so the pantry's new amount is worked out.
 * - ask: the cook says "All gone / Some left / Unchanged".
 */
export type RowPlan =
  | { kind: "absent" }
  | { kind: "unused" }
  | { kind: "auto"; remaining: number; overdrawn: boolean }
  // defaultChoice null: the cook has to pick one before confirming.
  | { kind: "ask"; defaultChoice: RowChoice | null };

export function planRow(used: number | null, usedUnit: string | null, item: PantryItem | null): RowPlan {
  if (!item) return { kind: "absent" };
  if (used === 0) return { kind: "unused" };
  // No amount in the recipe (a pinch of salt): leave the pantry alone unless told.
  if (used === null) return { kind: "ask", defaultChoice: "unchanged" };

  const have = item.quantity === null ? NaN : Number(item.quantity);
  const taken = convertAmount(used, usedUnit, item.unit);
  if (!Number.isFinite(have) || taken === null) return { kind: "ask", defaultChoice: null };

  const remaining = roundAmount(have - taken);
  return remaining <= 0
    ? { kind: "auto", remaining: 0, overdrawn: remaining < 0 }
    : { kind: "auto", remaining, overdrawn: false };
}

/** The cook's answer for an "ask" row. `left` is in the pantry's unit. */
export type RowAnswer = { choice: RowChoice; left: number | null; leftUnit: string | null };

/** What happens to one pantry item: nothing, a new amount, or it ran out. */
export type PantryChange =
  | { kind: "none" }
  | { kind: "set"; quantity: number; unit: string | null }
  | { kind: "remove" };

/** null when an "ask" row has no answer and no default yet. */
export function pantryChange(plan: RowPlan, item: PantryItem | null, answer: RowAnswer | null): PantryChange | null {
  switch (plan.kind) {
    case "absent":
    case "unused":
      return { kind: "none" };
    case "auto":
      return plan.remaining <= 0 ? { kind: "remove" } : { kind: "set", quantity: plan.remaining, unit: item?.unit ?? null };
    case "ask": {
      const choice = answer?.choice ?? plan.defaultChoice;
      if (choice === null) return null;
      if (choice === "unchanged") return { kind: "none" };
      if (choice === "gone") return { kind: "remove" };
      const left = roundAmount(answer?.left ?? 0);
      if (left <= 0) return { kind: "remove" };
      // The pantry's own unit wins; a unit is only asked for when it has none.
      const unit = item?.unit?.trim() ? item.unit : answer?.leftUnit?.trim() || null;
      return { kind: "set", quantity: left, unit };
    }
  }
}

/** A cook's multiplier, or null if it's outside ¼× to 10×. Rounded to 2 decimals. */
export function parseMultiplier(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return null;
  const rounded = roundAmount(n);
  return rounded >= MULTIPLIER_MIN && rounded <= MULTIPLIER_MAX ? rounded : null;
}

/** An amount typed by the cook, or null if it isn't a number from 0 up. */
export function parseAmount(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= AMOUNT_MAX ? n : null;
}

/** A recipe amount scaled by the multiplier, rounded for the database. */
export function scaleAmount(quantity: string | null, multiplier: number): number | null {
  if (quantity === null || quantity.trim() === "") return null;
  const n = Number(quantity);
  return Number.isFinite(n) ? roundAmount(n * multiplier) : null;
}

/** One ingredient's outcome after confirming, for the summary. */
export type CookOutcome = {
  name: string;
  used: number | null;
  usedUnit: string | null;
  change: PantryChange["kind"];
  addedToGrocery: boolean;
};

/** "a", "a and b", "a, b and c". */
function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/**
 * The line shown after confirming, e.g. "Took 2 cup flour and 3 eggs from the
 * pantry, flour ran out." plus a sentence for the grocery list.
 */
export function summarizeCook(outcomes: CookOutcome[]): string {
  const taken = outcomes.filter((o) => o.change !== "none");
  const ranOut = taken.filter((o) => o.change === "remove").map((o) => o.name);
  const grocery = outcomes.filter((o) => o.addedToGrocery).map((o) => o.name);

  let text: string;
  if (taken.length === 0) {
    text = "Nothing came out of the pantry.";
  } else {
    const items = taken.map((o) => (o.used ? `${formatQuantity(o.used, o.usedUnit)} ${o.name}` : o.name));
    text = `Took ${joinList(items)} from the pantry`;
    text += ranOut.length > 0 ? `, ${joinList(ranOut)} ran out.` : ".";
  }
  if (grocery.length > 0) text += ` Added ${joinList(grocery)} to the grocery list.`;
  return text;
}

