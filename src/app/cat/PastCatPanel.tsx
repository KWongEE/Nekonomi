// The cat in the meal log's Day view (Issue #26): how it looked at the end of
// that day, or as it is now for today. Past days show a still frame, since
// it's a snapshot; today's cat moves like the one at the top of the page.
import type { PastCatView } from "@/lib/past-cat";
import { BowlMeter } from "./BowlMeter";
import { CatSprite } from "./CatSprite";
import { SHAPES } from "./cat-state";

function fedText(count: number): string {
  if (count === 0) return "Not fed this day.";
  return `Fed ${count === 1 ? "once" : count === 2 ? "twice" : `${count} times`} this day.`;
}

export function PastCatPanel({ view }: { view: PastCatView }) {
  if (view.state === "future") return null;

  if (view.state === "before-first-meal") {
    return (
      <div className="border-b border-slate-800 px-5 py-4 text-sm text-slate-500">
        🐾 The cat hadn&apos;t moved in yet. It arrives with your household&apos;s first logged meal.
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4 border-b border-slate-800 px-5 py-4">
      <div className="shrink-0 rounded-xl bg-slate-950/60 p-1">
        <CatSprite
          name={view.name}
          coat={view.coat}
          shape={view.shape}
          level={view.level}
          scale={2}
          still={!view.isToday}
        />
      </div>
      <div className="min-w-0 space-y-1 text-sm">
        <p className="text-slate-400">
          {view.isToday ? `${view.name} right now` : `${view.name} at the end of the day`}
        </p>
        <BowlMeter level={view.level} scale={2} />
        <p className="text-slate-300">
          {SHAPES[view.shape]} <span className="text-slate-500">· {fedText(view.fedCount)}</span>
        </p>
      </div>
    </div>
  );
}
