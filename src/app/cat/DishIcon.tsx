// The dish the cat ate for a meal, as a small pixel icon (Issue #25): the
// dish's own drawing, a generic dish, or a takeout box. Decorative: the meal's
// name next to it says what it is.
import { PALETTES, keyColor, spriteFor, spriteGrid, toRuns } from "./pixels";
import type { MealSprite } from "./sprites";

export function DishIcon({ meal, size = 32 }: { meal: MealSprite; size?: number }) {
  const sprite = spriteFor(meal);
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" className="shrink-0">
      {toRuns(spriteGrid(sprite)).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={keyColor(r.key, PALETTES.orange, sprite)} />
      ))}
    </svg>
  );
}
