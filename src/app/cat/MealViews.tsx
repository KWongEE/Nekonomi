// The meal log's Day, Week, Month and Year views (Issue #22). Server
// components: every day links to its Day view, the day detail.
import Link from "next/link";
import type { MealLogEntry } from "./actions";
import { CuisinePicker } from "./CuisinePicker";
import { DeleteMealButton } from "./DeleteMealButton";
import { DishIcon } from "./DishIcon";
import { mealSprite } from "./sprites";
import { daysBetween, mealDisplayName } from "./meals";
import { ScrollToPosition } from "./ScrollToPosition";
import {
  type DayCounts,
  countByDay,
  dayLabel,
  dayShade,
  datesBetween,
  monthGrid,
  periodRange,

  yearGrid,
} from "./periods";

type ViewProps = {
  date: string;
  today: string;
  meals: MealLogEntry[];
  showWho: boolean;
  dayHref: (date: string) => string;
};

const KIND_EMOJI = { cooked: "🍳", out: "🍜" } as const;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function Totals({ meals }: { meals: MealLogEntry[] }) {
  const cooked = meals.filter((m) => m.kind === "cooked").length;
  const out = meals.length - cooked;
  if (meals.length === 0) return <p className="text-sm text-slate-500">No meals logged.</p>;
  return (
    <p className="text-sm text-slate-400">
      {`🍳 ${cooked} home-cooked · 🍜 ${out} eaten out`}
    </p>
  );
}

/** The day detail: that day's meals. */
export function DayView({ meals, showWho }: ViewProps) {
  if (meals.length === 0) {
    return <p className="px-5 py-10 text-center text-sm text-slate-500">No meals logged on this day.</p>;
  }
  return (
    <ul>
      {meals.map((meal, i) => {
        const name = mealDisplayName(meal.kind, meal.name);
        return (
          <li
            key={meal.id}
            className={`flex items-center gap-4 px-5 py-3 ${i !== 0 ? "border-t border-slate-800/60" : ""}`}
          >
            {/* What the cat ate (Issue #25). */}
            <DishIcon meal={mealSprite(meal.kind, meal.sprite)} />
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-4">
              <span className="text-sm text-slate-100 sm:flex-1">
                {name}
                <span className="sr-only">{meal.kind === "out" ? " (eaten out)" : " (home-cooked)"}</span>
              </span>
              <CuisinePicker mealId={meal.id} mealName={name} cuisine={meal.cuisine} editable={meal.isMine} />
            </div>
            {showWho && <span className="shrink-0 text-xs text-slate-500">{meal.loggedBy}</span>}
            {meal.isMine ? (
              <DeleteMealButton mealId={meal.id} mealName={name} />
            ) : (
              <span className="w-7" aria-hidden />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function byDay(meals: MealLogEntry[]): Map<string, MealLogEntry[]> {
  const days = new Map<string, MealLogEntry[]>();
  for (const meal of meals) days.set(meal.eatenOn, [...(days.get(meal.eatenOn) ?? []), meal]);
  return days;
}

/** Seven days, Monday to Sunday: columns on wide screens, a list on phones. */
export function WeekView({ date, today, meals, showWho, dayHref }: ViewProps) {
  const { from, to } = periodRange("week", date);
  const days = byDay(meals);
  return (
    <ol className="grid grid-cols-1 sm:grid-cols-7 sm:divide-x divide-slate-800/60">
      {datesBetween(from, to).map((day, i) => {
        const dayMeals = days.get(day) ?? [];
        return (
          <li key={day} className={`min-h-0 p-3 sm:min-h-40 ${i !== 0 ? "border-t border-slate-800/60 sm:border-t-0" : ""}`}>
            <Link
              href={dayHref(day)}
              prefetch={false}
              aria-label={dayLabel(day, countByDay(dayMeals).get(day))}
              className={`mb-2 inline-flex items-baseline gap-1.5 rounded-lg px-1.5 py-0.5 text-xs font-semibold transition hover:bg-slate-800 ${
                day === today ? "bg-amber-400/15 text-amber-300" : "text-slate-400"
              }`}
            >
              <span>{WEEKDAYS[i]}</span>
              <span className="text-slate-500">{Number(day.slice(8))}</span>
            </Link>
            {dayMeals.length === 0 ? (
              <p className="px-1.5 text-xs text-slate-700" aria-hidden>
                —
              </p>
            ) : (
              <ul className="space-y-1.5">
                {dayMeals.map((meal) => (
                  <li key={meal.id} className="px-1.5 text-xs leading-snug text-slate-200">
                    <span aria-hidden>{KIND_EMOJI[meal.kind]} </span>
                    {mealDisplayName(meal.kind, meal.name)}
                    {showWho && <span className="block text-[11px] text-slate-500">{meal.loggedBy}</span>}
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}

const MAX_DOTS = 3;

/** A calendar for the month, with a 🍳 or 🍜 for each meal. */
export function MonthView({ date, today, meals, dayHref }: ViewProps) {
  const counts = countByDay(meals);
  return (
    <div className="p-3">
      <div className="grid grid-cols-7 pb-1 text-center text-[11px] font-medium text-slate-500" aria-hidden>
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {monthGrid(date).flat().map(({ date: day, inMonth }) => {
          const dayMeals = meals.filter((m) => m.eatenOn === day);
          return (
            <Link
              key={day}
              href={dayHref(day)}
              prefetch={false}
              aria-label={dayLabel(day, counts.get(day))}
              className={`flex aspect-square flex-col items-center justify-start gap-0.5 rounded-lg p-1 transition hover:bg-slate-800 sm:aspect-auto sm:h-16 ${
                inMonth ? "bg-slate-800/40" : "opacity-35"
              } ${day === today ? "ring-1 ring-amber-400" : ""}`}
            >
              <span className={`text-xs ${day === today ? "font-bold text-amber-300" : "text-slate-400"}`}>
                {Number(day.slice(8))}
              </span>
              <span className="flex flex-wrap justify-center text-[10px] leading-none sm:text-xs" aria-hidden>
                {dayMeals.slice(0, MAX_DOTS).map((m) => (
                  <span key={m.id}>{KIND_EMOJI[m.kind]}</span>
                ))}
                {dayMeals.length > MAX_DOTS && (
                  <span className="text-slate-400">+{dayMeals.length - MAX_DOTS}</span>
                )}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

// Year view shades, from no meals to all eaten out (see dayShade).
const SHADES = ["bg-slate-800", "bg-emerald-500", "bg-emerald-300", "bg-amber-300", "bg-orange-400", "bg-rose-500"];
const SHADE_NAMES = ["", "All home-cooked", "Mostly home-cooked", "Even", "Mostly eaten out", "All eaten out"];

/** Every day of the year in week columns, shaded by home-cooked versus eaten out. */
export function YearView({ date, today, meals, dayHref }: ViewProps) {
  const counts: Map<string, DayCounts> = countByDay(meals);
  const { weeks, monthStarts } = yearGrid(Number(date.slice(0, 4)));
  // One label column, then a column per week. Squares stretch to fill the
  // card on a computer; on a phone they stop at 8px and the grid scrolls.
  // Where today falls in the year (0 to 1), or the end for past years.
  const year = date.slice(0, 4);
  const todayFraction =
    today.slice(0, 4) === year ? (daysBetween(`${year}-01-01`, today) ?? 0) / 365 : today > year ? 1 : 0;
  const columns = { gridTemplateColumns: `28px repeat(${weeks.length}, minmax(8px, 1fr))` };
  return (
    <div className="space-y-4 p-5">
      <ScrollToPosition fraction={todayFraction} className="overflow-x-auto pb-2">
        <div style={{ minWidth: 28 + weeks.length * 10 }}>
          <div className="mb-[3px] grid gap-[2px] text-[10px] text-slate-500" style={columns} aria-hidden>
            {monthStarts.map((m) => (
              <span key={m.label} style={{ gridColumnStart: m.column + 2 }}>
                {m.label}
              </span>
            ))}
          </div>
          <div className="grid grid-flow-col grid-rows-7 gap-[2px]" style={columns}>
            {WEEKDAYS.map((d, i) => (
              <span key={d} className="sticky left-0 z-10 self-stretch bg-slate-900 text-[10px] leading-[8px] text-slate-500 flex items-center" aria-hidden>
                {i % 2 === 0 ? d : ""}
              </span>
            ))}
            {weeks.flat().map((day, i) =>
              day ? (
                <Link
                  key={day}
                  href={dayHref(day)}
                  prefetch={false}
                  aria-label={dayLabel(day, counts.get(day))}
                  title={dayLabel(day, counts.get(day))}
                  className={`aspect-square rounded-[2px] ${SHADES[dayShade(counts.get(day))]} ${
                    day > today ? "opacity-40" : ""
                  } ${day === today ? "outline outline-1 outline-amber-300" : ""} hover:outline hover:outline-1 hover:outline-slate-300`}
                />
              ) : (
                <span key={`pad-${i}`} className="aspect-square" aria-hidden />
              )
            )}
          </div>
        </div>
      </ScrollToPosition>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
        <span>Home-cooked</span>
        {SHADES.slice(1).map((shade, i) => (
          <span key={shade} className={`size-[11px] rounded-[2px] ${shade}`} title={SHADE_NAMES[i + 1]} />
        ))}
        <span>Eaten out</span>
        <span className="flex items-center gap-1.5">
          <span className={`size-[11px] rounded-[2px] ${SHADES[0]}`} /> No meals
        </span>
      </div>
    </div>
  );
}

