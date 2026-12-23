// The two Wrapped charts (Issue #24), as plain SVG: a donut of cuisines and
// bars for the seven weekdays. Drawn here instead of with a chart library;
// the numbers are also written out, so screen readers get them as text.
import type { Cuisine } from "../cuisines";
import { WEEKDAYS } from "../wrapped";

// Distinct, readable on the dark card; repeats only past 13 cuisines.
const SLICE_COLORS = [
  "#fbbf24", "#f87171", "#34d399", "#60a5fa", "#c084fc", "#fb923c", "#2dd4bf",
  "#f472b6", "#a3e635", "#38bdf8", "#e879f9", "#facc15", "#94a3b8",
];

export function CuisineDonut({ counts }: { counts: { cuisine: Cuisine; count: number }[] }) {
  const total = counts.reduce((sum, c) => sum + c.count, 0);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  // Each slice is a dashed circle stroke, offset to start where the last ended.
  const slices = counts.map((c, i) => {
    const length = (c.count / total) * circumference;
    const before = counts.slice(0, i).reduce((sum, p) => sum + (p.count / total) * circumference, 0);
    return { ...c, color: SLICE_COLORS[i % SLICE_COLORS.length], length, offset: -before };
  });

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <svg viewBox="0 0 100 100" className="h-40 w-40 shrink-0 -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={radius} fill="none" stroke="#1e293b" strokeWidth="18" />
        {slices.map((s) => (
          <circle
            key={s.cuisine}
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke={s.color}
            strokeWidth="18"
            strokeDasharray={`${s.length} ${circumference - s.length}`}
            strokeDashoffset={s.offset}
          />
        ))}
      </svg>
      <ul className="grid grid-cols-2 gap-x-5 gap-y-1 text-sm">
        {slices.map((s) => (
          <li key={s.cuisine} className="flex items-center gap-2">
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: s.color }} aria-hidden />
            <span className="text-slate-200">{s.cuisine}</span>
            <span className="text-slate-400">{s.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function WeekdayBars({ counts, highlight }: { counts: number[]; highlight: number }) {
  const most = Math.max(...counts, 1);
  return (
    <div>
      <div className="flex h-36 items-end gap-2" aria-hidden>
        {counts.map((count, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-xs text-slate-400">{count}</span>
            <div
              className={`w-full rounded-t-md ${i === highlight ? "bg-amber-400" : "bg-slate-600"}`}
              style={{ height: `${Math.max((count / most) * 100, 3)}px` }}
            />
            <span className={`text-xs ${i === highlight ? "font-semibold text-amber-300" : "text-slate-400"}`}>
              {WEEKDAYS[i].slice(0, 3)}
            </span>
          </div>
        ))}
      </div>
      <p className="sr-only">
        Meals out by weekday: {counts.map((count, i) => `${WEEKDAYS[i]} ${count}`).join(", ")}.
      </p>
    </div>
  );
}
