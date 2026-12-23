// Ways into Nekonomi Wrapped (Issue #24): a link with a year picker on /cat,
// and a highlighted card on the home page in December and January.
import Link from "next/link";

/** "Your 2026 Wrapped", plus links to every other year that has one. */
export function WrappedLinks({ years, thisYear }: { years: number[]; thisYear: number }) {
  const past = years.filter((y) => y !== thisYear).reverse();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-amber-400/30 bg-amber-400/5 px-5 py-4">
      <Link href={`/cat/wrapped/${thisYear}`} className="font-semibold text-amber-300 hover:text-amber-200">
        🎁 Your {thisYear} Wrapped <span className="font-normal text-slate-400">(so far)</span> →
      </Link>
      {past.length > 0 && (
        <nav aria-label="Past years" className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
          <span>Past years:</span>
          {past.map((y) => (
            <Link key={y} href={`/cat/wrapped/${y}`} className="rounded-lg px-2 py-0.5 text-slate-300 hover:bg-slate-800">
              {y}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

/** The home page's card for the year that's ending (December) or just ended (January). */
export function WrappedHomeCard({ year }: { year: number }) {
  return (
    <Link
      href={`/cat/wrapped/${year}`}
      className="flex items-center gap-4 rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-500/20 to-rose-500/10 px-5 py-5 transition hover:border-amber-300 active:scale-[0.99]"
    >
      <span className="text-3xl">🎁</span>
      <div>
        <p className="font-semibold text-slate-50">Your {year} Wrapped is here</p>
        <p className="mt-0.5 text-sm text-slate-300">Your year in meals, and how the cat got on.</p>
      </div>
    </Link>
  );
}
