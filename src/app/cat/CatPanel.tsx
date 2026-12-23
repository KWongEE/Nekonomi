// The cat at the top of /cat (Issue #21): larger, with its name and coat to
// change, its hunger, its shape and the 4 weeks of meals behind it.
import type { CatView } from "@/lib/cat";
import { BowlMeter } from "./BowlMeter";
import { CatName, CoatPicker } from "./CatControls";
import { EatingCat } from "./EatingCat";
import { SHAPES } from "./cat-state";

// What each shape is like, Noodle to Bao. None of them is a bad cat.
const SHAPE_NOTES = [
  "Full of zoomies.",
  "Sporty and playful.",
  "Just right.",
  "Soft and cuddly.",
  "Round, happy and very nappy.",
];

export function CatPanel({ cat }: { cat: CatView }) {
  return (
    <div className="flex flex-col items-center gap-5 rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:flex-row sm:items-center">
      <div className="shrink-0 rounded-xl bg-slate-950/60 p-2">
        <EatingCat
          name={cat.name}
          coat={cat.coat}
          shape={cat.shape}
          level={cat.level}
          scale={7}
          // Eats the latest meal once, if it was logged in the last few minutes (Issue #25).
          recentMeal={cat.lastMeal && { ...cat.lastMeal, loggedAt: cat.lastMeal.loggedAt.toISOString() }}
        />
      </div>
      <div className="w-full space-y-3">
        <CatName name={cat.name} />
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
          <dt className="text-slate-500">Hunger</dt>
          <dd>
            <BowlMeter level={cat.level} />
          </dd>
          <dt className="text-slate-500">Shape</dt>
          <dd className="text-slate-200">
            {SHAPES[cat.shape]} <span className="text-slate-500">· {SHAPE_NOTES[cat.shape]}</span>
          </dd>
          <dt className="text-slate-500">4 weeks</dt>
          <dd className="text-slate-300">
            🍳 {cat.cooked} home-cooked · 🍜 {cat.out} eaten out
          </dd>
        </dl>
        <CoatPicker coat={cat.coat} />
      </div>
    </div>
  );
}
