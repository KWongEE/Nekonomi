// Dish sprites (Issue #25): the 16×16 pixel drawing of a dish that the cat
// eats. Claude draws one per dish name, once, and it's reused for every later
// meal of that name. Pure: shared by the server (validating Claude's drawing)
// and the browser (drawing it), and unit-tested directly.

export const SPRITE_SIZE = 16;
export const MAX_SPRITE_COLORS = 16;

/**
 * A 16×16 drawing: `rows` are 16 strings of 16 characters, each "." for
 * transparent or a hex digit (0–f) picking a color from `palette`, which has
 * 1 to 16 "#rrggbb" colors.
 */
export type DishSprite = { palette: string[]; rows: string[] };

const HEX_COLOR = /^#[0-9a-f]{6}$/;
const ROW = /^[.0-9a-f]{16}$/;

/**
 * Claude's drawing checked and tidied (colors lowercased), or null if it isn't
 * a valid sprite: wrong size, bad colors, too many colors, a pixel naming a
 * color that isn't in the palette, or nothing drawn at all.
 */
export function validateSprite(raw: unknown): DishSprite | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { palette, rows } = raw as { palette?: unknown; rows?: unknown };
  if (!Array.isArray(palette) || !Array.isArray(rows)) return null;
  if (palette.length < 1 || palette.length > MAX_SPRITE_COLORS || rows.length !== SPRITE_SIZE) return null;

  const colors = palette.map((c) => (typeof c === "string" ? c.trim().toLowerCase() : ""));
  if (!colors.every((c) => HEX_COLOR.test(c))) return null;

  const lines = rows.map((r) => (typeof r === "string" ? r.toLowerCase() : ""));
  if (!lines.every((r) => ROW.test(r))) return null;

  let drawn = 0;
  for (const line of lines) {
    for (const ch of line) {
      if (ch === ".") continue;
      if (parseInt(ch, 16) >= colors.length) return null;
      drawn++;
    }
  }
  return drawn === 0 ? null : { palette: colors, rows: lines };
}

/**
 * The key a dish's drawing is stored under: its name lowercased with spacing
 * squashed, so "Pad Thai", "pad thai" and " pad  thai " share one drawing.
 */
export function spriteNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/** What the cat eats for a meal: its drawing, or the hand-drawn fallback for its kind. */
export type MealSprite =
  | { kind: "drawn"; sprite: DishSprite }
  | { kind: "generic-dish" }
  | { kind: "takeout" };

/** Meals out are a takeout box; home meals their drawing when there is one, else a generic dish. */
export function mealSprite(kind: "cooked" | "out", sprite: DishSprite | null): MealSprite {
  if (kind === "out") return { kind: "takeout" };
  return sprite ? { kind: "drawn", sprite } : { kind: "generic-dish" };
}
