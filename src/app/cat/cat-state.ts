// The Nekonomi cat's hunger and shape (Issue #21), as pure functions of the
// household's meals and a moment in time, so they work for today and for any
// past day (the Day view, Issue #26; Wrapped, Issue #24). No database here.
import { CAT_COATS, type CatCoat } from "./coats";
import { addDays } from "./meals";

// ─── Hunger ───────────────────────────────────────────────

export const HUNGER_LABELS = ["Hungry", "Peckish", "Content", "Full"] as const;
export type HungerLabel = (typeof HUNGER_LABELS)[number];

const HOUR_MS = 60 * 60 * 1000;
// Hours after a meal when the bowl drops to Content, Peckish, then empty.
const CONTENT_AFTER = 12;
const PECKISH_AFTER = 24;
const HUNGRY_AFTER = 48;

/**
 * How full the cat's bowl is, from 3 (Full, just fed) down to 0 (Hungry), by
 * the time since the household's latest meal was logged. No meals yet is 0.
 */
export function bowlLevel(lastFedAt: Date | null, now: Date = new Date()): 0 | 1 | 2 | 3 {
  if (!lastFedAt) return 0;
  const hours = (now.getTime() - lastFedAt.getTime()) / HOUR_MS;
  if (hours < CONTENT_AFTER) return 3;
  if (hours < PECKISH_AFTER) return 2;
  if (hours < HUNGRY_AFTER) return 1;
  return 0;
}

export function hungerLabel(level: 0 | 1 | 2 | 3): HungerLabel {
  return HUNGER_LABELS[level];
}

// ─── Shape ────────────────────────────────────────────────

/** From very fit to very chubby. All of them are good cats. */
export const SHAPES = ["Noodle", "Breadstick", "Dumpling", "Mochi", "Bao"] as const;
export type ShapeName = (typeof SHAPES)[number];
export type ShapeStep = 0 | 1 | 2 | 3 | 4;

export const SHAPE_DAYS = 28;
// Fewer meals than this in the window keeps the cat a Dumpling.
export const MIN_MEALS_FOR_SHAPE = 5;
// Highest share eaten out for each step below Bao.
const SHAPE_LIMITS = [0.1, 0.25, 0.4, 0.6];

export const MIDDLE_SHAPE: ShapeStep = 2;

/** The shape for a number of home-cooked and eaten-out meals. */
export function shapeFromCounts(cooked: number, out: number): ShapeStep {
  const total = cooked + out;
  if (total < MIN_MEALS_FOR_SHAPE) return MIDDLE_SHAPE;
  const share = out / total;
  const step = SHAPE_LIMITS.findIndex((limit) => share <= limit);
  return (step === -1 ? 4 : step) as ShapeStep;
}

/** The first date of the 28 days ending on `today` (both included). */
export function shapeWindowStart(today: string): string {
  return addDays(today, -(SHAPE_DAYS - 1));
}

/** Home-cooked and eaten-out counts for meals eaten in the 28 days ending on `today`. */
export function countShapeWindow(
  meals: { kind: "cooked" | "out"; eatenOn: string }[],
  today: string
): { cooked: number; out: number } {
  const from = shapeWindowStart(today);
  let cooked = 0;
  let out = 0;
  for (const meal of meals) {
    if (meal.eatenOn < from || meal.eatenOn > today) continue;
    if (meal.kind === "out") out += 1;
    else cooked += 1;
  }
  return { cooked, out };
}

/** The cat's shape on `today`, from the household's meals. */
export function shapeOn(meals: { kind: "cooked" | "out"; eatenOn: string }[], today: string): ShapeStep {
  const { cooked, out } = countShapeWindow(meals, today);
  return shapeFromCounts(cooked, out);
}

// ─── What it's doing ──────────────────────────────────────

export type Pose = "idle" | "play" | "nap" | "hungry" | "eat";

/** The pose the cat moves to when it isn't idle: fit cats play, chubby ones nap. */
export function shapePose(shape: ShapeStep): Pose {
  if (shape <= 1) return "play";
  if (shape >= 3) return "nap";
  return "idle";
}

/** The pose it starts in and comes back to: by its bowl when hungry. */
export function restingPose(level: 0 | 1 | 2 | 3, shape: ShapeStep): Pose {
  return level === 0 ? "hungry" : shapePose(shape);
}

// ─── Name and coat ────────────────────────────────────────

export const CAT_NAME_MAX = 20;
export const DEFAULT_CAT_NAME = "Neko";

export const COAT_LABELS: Record<CatCoat, string> = {
  orange: "orange tabby",
  black: "black",
  grey: "grey",
  calico: "calico",
};

/** A cat name as typed: trimmed, spaces squashed, 1 to 20 characters; or null. */
export function cleanCatName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  return name.length >= 1 && name.length <= CAT_NAME_MAX ? name : null;
}

export function isCoat(value: unknown): value is CatCoat {
  return typeof value === "string" && (CAT_COATS as readonly string[]).includes(value);
}

const POSE_WORDS: Record<Pose, string> = {
  idle: "relaxing",
  play: "playing",
  nap: "napping",
  hungry: "sitting by its bowl, meowing",
  eat: "eating",
};

/** For screen readers: "Neko, a Mochi-shaped orange tabby, napping. Content." */
export function describeCat(name: string, coat: CatCoat, shape: ShapeStep, level: 0 | 1 | 2 | 3): string {
  const pose = restingPose(level, shape);
  return `${name}, a ${SHAPES[shape]}-shaped ${COAT_LABELS[coat]} cat, ${POSE_WORDS[pose]}. ${hungerLabel(level)}.`;
}
