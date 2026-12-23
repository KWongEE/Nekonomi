// The cat's hunger as a little pixel bowl that empties in four steps, with
// its word (Issue #21). Decorative art; the word carries the meaning.
import { hungerLabel } from "./cat-state";
import { PALETTES, bowlMeterGrid, toRuns } from "./pixels";

export function BowlMeter({ level, scale = 3 }: { level: 0 | 1 | 2 | 3; scale?: number }) {
  const palette = PALETTES.orange; // the bowl and food colors are the same in every coat
  return (
    <span className="inline-flex items-center gap-2 text-sm text-slate-300">
      <svg aria-hidden width={12 * scale} height={6 * scale} viewBox="0 0 12 6" shapeRendering="crispEdges">
        {toRuns(bowlMeterGrid(level)).map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={palette[r.key]} />
        ))}
      </svg>
      {hungerLabel(level)}
    </span>
  );
}
