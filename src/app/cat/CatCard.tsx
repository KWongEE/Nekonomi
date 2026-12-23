// The cat on the home page (Issue #21), with its name and hunger. It links to
// /cat, where it lives above the meal log.
import Link from "next/link";
import type { CatView } from "@/lib/cat";
import { BowlMeter } from "./BowlMeter";
import { EatingCat } from "./EatingCat";

export function CatCard({ cat }: { cat: CatView }) {
  return (
    <Link
      href="/cat"
      className="flex items-center gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-4 transition hover:border-amber-400/40 hover:bg-slate-800/50"
    >
      <div className="shrink-0">
        {/* Eats what was just logged on this page (Issue #25). */}
        <EatingCat name={cat.name} coat={cat.coat} shape={cat.shape} level={cat.level} scale={3} listen />
      </div>
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-slate-50">{cat.name}</p>
        <BowlMeter level={cat.level} scale={2} />
        <p className="text-xs text-slate-500">{cat.level === 0 ? "Log a meal to feed them." : "Fed by every meal you log."}</p>
      </div>
    </Link>
  );
}
