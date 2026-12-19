// The cat's page. For now it holds the meal log (Issue #18), browsable as a
// list or by Day, Week, Month and Year (Issue #22); the Nekonomi cat itself
// moves in above it in Issue #21.
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { auth } from "@/auth";
import { HomeLink } from "@/components/HomeLink";
import { tagMealCuisines } from "@/lib/meal-cuisine";
import { getMealLog, getMealsBetween } from "./actions";
import { CuisinePicker } from "./CuisinePicker";
import { DeleteMealButton } from "./DeleteMealButton";
import { DayView, MonthView, Totals, WeekView, YearView } from "./MealViews";
import { MEAL_LOG_PAGE, formatMealDate, mealDisplayName } from "./meals";
import {
  type CalendarPeriod,
  type Period,
  PERIODS,
  PERIOD_LABELS,
  TIME_ZONE_COOKIE,
  isIsoDate,
  periodRange,
  periodTitle,
  shiftPeriod,
  todayInTimeZone,
} from "./periods";
import { TimeZoneSync } from "./TimeZoneSync";

export const metadata = {
  title: "Meal Log — Nekonomi",
  description: "Everything you and your household have eaten.",
};

type Who = "mine" | "household";
type State = { who: Who; period: Period; date: string; show: number };

const VIEWS = { day: DayView, week: WeekView, month: MonthView, year: YearView };

export default async function CatPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  // Fill in cuisines for meals logged before Issue #23, a few at a time,
  // after the page has been sent.
  after(() => tagMealCuisines(userId));

  const timeZone = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  const today = todayInTimeZone(timeZone);
  const params = await searchParams;
  const state: State = {
    who: params.who === "household" ? "household" : "mine",
    period: PERIODS.includes(params.period as Period) ? (params.period as Period) : "list",
    date: isIsoDate(params.date) ? params.date : today,
    show: Math.min(Math.max(Number(params.show) || MEAL_LOG_PAGE, MEAL_LOG_PAGE), 1000),
  };

  // A link to this page with some of the state changed. Defaults are left out
  // of the URL, so the plain /cat link stays clean.
  const href = (next: Partial<State>) => {
    const s = { ...state, show: MEAL_LOG_PAGE, ...next };
    const query = new URLSearchParams();
    if (s.period !== "list") query.set("period", s.period);
    if (s.period !== "list" && s.date !== today) query.set("date", s.date);
    if (s.who === "household") query.set("who", "household");
    if (s.period === "list" && s.show !== MEAL_LOG_PAGE) query.set("show", String(s.show));
    const text = query.toString();
    return text ? `/cat?${text}` : "/cat";
  };

  const tabClass = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      active ? "bg-amber-400 text-slate-900" : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
    }`;

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100">
      <TimeZoneSync serverTimeZone={timeZone} />
      <div className="mx-auto max-w-2xl space-y-8">
        <HomeLink />

        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">🐱 Meal Log</h1>
          <p className="mt-1 text-sm text-slate-400">
            Every meal you log, cooked at home or eaten out. The Nekonomi cat moves in here soon.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav className="flex flex-wrap gap-1" aria-label="View">
            {PERIODS.map((period) => (
              <Link
                key={period}
                href={href({ period })}
                aria-current={state.period === period ? "page" : undefined}
                className={tabClass(state.period === period)}
              >
                {PERIOD_LABELS[period]}
              </Link>
            ))}
          </nav>
          <nav className="flex gap-1" aria-label="Whose meals">
            <Link href={href({ who: "mine" })} className={tabClass(state.who === "mine")}>
              Mine
            </Link>
            <Link href={href({ who: "household" })} className={tabClass(state.who === "household")}>
              Household
            </Link>
          </nav>
        </div>

        {state.period === "list" ? (
          <ListView state={state} today={today} href={href} />
        ) : (
          <CalendarView state={state} period={state.period} today={today} href={href} />
        )}
      </div>
    </div>
  );
}

type SectionProps = { state: State; today: string; href: (next: Partial<State>) => string };

async function CalendarView({ state, period, today, href }: SectionProps & { period: CalendarPeriod }) {
  const { from, to } = periodRange(period, state.date);
  const meals = await getMealsBetween(state.who, from, to);
  const View = VIEWS[period];
  const isCurrent = today >= from && today <= to;
  const arrowClass =
    "rounded-lg px-3 py-1.5 text-sm text-slate-300 transition hover:bg-slate-800 hover:text-slate-100";

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-200">{periodTitle(period, state.date)}</h2>
          <Totals meals={meals} />
        </div>
        <nav className="flex items-center gap-1" aria-label={`Change ${PERIOD_LABELS[period].toLowerCase()}`}>
          <Link
            href={href({ date: shiftPeriod(period, state.date, -1) })}
            aria-label={`Previous ${PERIOD_LABELS[period].toLowerCase()}`}
            className={arrowClass}
          >
            ←
          </Link>
          {!isCurrent && (
            <Link href={href({ date: today })} className={arrowClass}>
              Today
            </Link>
          )}
          <Link
            href={href({ date: shiftPeriod(period, state.date, 1) })}
            aria-label={`Next ${PERIOD_LABELS[period].toLowerCase()}`}
            className={arrowClass}
          >
            →
          </Link>
        </nav>
      </div>
      <View
        date={state.date}
        today={today}
        meals={meals}
        showWho={state.who === "household"}
        dayHref={(date) => href({ period: "day", date })}
      />
    </div>
  );
}

/** Every meal, newest first, 30 at a time (Issue #18). */
async function ListView({ state, today, href }: SectionProps) {
  const { entries, hasMore } = await getMealLog(state.who, state.show);
  const currentYear = Number(today.slice(0, 4));

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
      <div className="border-b border-slate-800 px-5 py-3">
        <h2 className="text-sm font-semibold text-slate-300">
          {state.who === "household" ? "Household meals" : "Your meals"}
        </h2>
      </div>

      {entries.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-500">
          No meals logged yet. Use{" "}
          <Link href="/" className="text-amber-300 underline underline-offset-4">
            I cooked or I ate out
          </Link>{" "}
          on the home page.
        </p>
      ) : (
        <ul>
          {entries.map((meal, i) => {
            const name = mealDisplayName(meal.kind, meal.name);
            return (
              <li
                key={meal.id}
                className={`flex items-center gap-4 px-5 py-3 ${i !== 0 ? "border-t border-slate-800/60" : ""}`}
              >
                <Link
                  href={href({ period: "day", date: meal.eatenOn })}
                  prefetch={false}
                  className="w-20 shrink-0 text-xs text-slate-500 hover:text-slate-300 sm:w-28"
                >
                  {formatMealDate(meal.eatenOn, currentYear)}
                </Link>
                {/* The cuisine sits under the name on phones, beside it on wider screens. */}
                <div className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-4">
                  <span className="text-sm text-slate-100 sm:flex-1">{name}</span>
                  <CuisinePicker mealId={meal.id} mealName={name} cuisine={meal.cuisine} editable={meal.isMine} />
                </div>
                {state.who === "household" && <span className="shrink-0 text-xs text-slate-500">{meal.loggedBy}</span>}
                {meal.isMine ? (
                  <DeleteMealButton mealId={meal.id} mealName={name} />
                ) : (
                  <span className="w-7" aria-hidden />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && (
        <div className="border-t border-slate-800 px-5 py-3 text-center">
          <Link
            href={href({ show: state.show + MEAL_LOG_PAGE })}
            scroll={false}
            className="text-sm text-amber-300 underline underline-offset-4"
          >
            Show more
          </Link>
        </div>
      )}
    </div>
  );
}
