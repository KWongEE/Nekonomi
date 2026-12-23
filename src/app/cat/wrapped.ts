// Nekonomi Wrapped (Issue #24): a year in review, worked out from the meal log.
// Pure: no database or auth, so every statistic and the title are unit-tested
// directly, and the client can import the types.
import { addDays } from "./meals";
import { weekdayIndex } from "./periods";
import { allowanceForWeek, tastiesByWeek, weekStartOf, type AllowanceChange } from "./tasties";
import { shapeOn, SHAPES, type ShapeStep } from "./cat-state";
import { spriteNameKey } from "./sprites";
import type { Cuisine } from "./cuisines";

// A year needs this many meals before Wrapped shows any statistics.
export const MIN_WRAPPED_MEALS = 10;
// Each card's own minimum; below it the card is skipped.
export const MIN_FAVORITE_COUNT = 2;
export const MIN_MONTH_MEALS = 5;
export const MIN_OUT_FOR_WEEKDAY = 5;
export const MIN_KNOWN_CUISINE = 5;
export const MIN_STREAK = 2;
// Title rules.
export const STREAK_MASTER_DAYS = 30;
export const HABIT_COUNT = 20;
export const CUISINE_TITLE_SHARE = 0.3;

export type WrappedMeal = {
  kind: "cooked" | "out";
  name: string | null;
  eatenOn: string;
  cuisine: Cuisine | null;
};

export type Favorite = { name: string; count: number };

export type Wrapped = {
  year: number;
  // During the year it's "so far"; once the year is over it's final.
  soFar: boolean;
  total: number;
  cooked: number;
  out: number;
  // Whole percent of meals cooked at home.
  homeShare: number;
  // Below MIN_WRAPPED_MEALS only the "Not enough meals yet" card shows.
  enough: boolean;
  cuisines: { top: Cuisine; counts: { cuisine: Cuisine; count: number }[]; known: number } | null;
  favoriteCooked: Favorite | null;
  favoriteOut: Favorite | null;
  // counts[0] is Monday.
  eatOutDay: { weekday: number; counts: number[] } | null;
  streak: { days: number; from: string; to: string } | null;
  // month is 1–12; share is the home-cooked fraction.
  bestMonth: { month: number; cooked: number; total: number } | null;
  tasties: { within: number; weeks: number } | null;
  journey: CatJourney | null;
  title: string;
};

export type CatJourney = { from: { date: string; shape: ShapeStep }; to: { date: string; shape: ShapeStep } };

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

const yearStart = (year: number) => `${year}-01-01`;
const yearEnd = (year: number) => `${year}-12-31`;

/** Whole percent, rounded; 0 when there's nothing to divide. */
export function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

/**
 * The most-logged name (case and spacing ignored) among these meals, shown as
 * first written. Ties go to the name eaten first. Unnamed meals don't count.
 */
export function favoriteMeal(meals: WrappedMeal[]): Favorite | null {
  const byKey = new Map<string, { name: string; count: number; first: string }>();
  for (const meal of [...meals].sort((a, b) => a.eatenOn.localeCompare(b.eatenOn))) {
    if (!meal.name?.trim()) continue;
    const key = spriteNameKey(meal.name);
    const entry = byKey.get(key);
    if (entry) entry.count += 1;
    else byKey.set(key, { name: meal.name.trim().replace(/\s+/g, " "), count: 1, first: meal.eatenOn });
  }
  let best: { name: string; count: number; first: string } | null = null;
  for (const entry of byKey.values()) {
    if (!best || entry.count > best.count) best = entry; // insertion order is first-eaten order
  }
  return best && best.count >= MIN_FAVORITE_COUNT ? { name: best.name, count: best.count } : null;
}

/** Meals per known cuisine (Unknown left out), most first; ties in the order first eaten. */
export function cuisineCounts(meals: WrappedMeal[]): Wrapped["cuisines"] {
  const counts = new Map<Cuisine, number>();
  for (const meal of [...meals].sort((a, b) => a.eatenOn.localeCompare(b.eatenOn))) {
    if (!meal.cuisine || meal.cuisine === "Unknown") continue;
    counts.set(meal.cuisine, (counts.get(meal.cuisine) ?? 0) + 1);
  }
  const list = [...counts].map(([cuisine, count]) => ({ cuisine, count }));
  list.sort((a, b) => b.count - a.count); // stable: ties keep first-eaten order
  const known = list.reduce((sum, c) => sum + c.count, 0);
  if (known < MIN_KNOWN_CUISINE) return null;
  return { top: list[0].cuisine, counts: list, known };
}

/** The weekday with the most meals out (ties: earlier in the week), with all seven counts. */
export function eatOutWeekday(meals: WrappedMeal[]): Wrapped["eatOutDay"] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const meal of meals) if (meal.kind === "out") counts[weekdayIndex(meal.eatenOn)] += 1;
  const total = counts.reduce((a, b) => a + b, 0);
  if (total < MIN_OUT_FOR_WEEKDAY) return null;
  return { weekday: counts.indexOf(Math.max(...counts)), counts };
}

/** The most consecutive days with at least one home-cooked meal (ties: the earlier run). */
export function longestStreak(meals: WrappedMeal[]): Wrapped["streak"] {
  const days = [...new Set(meals.filter((m) => m.kind === "cooked").map((m) => m.eatenOn))].sort();
  let best: { days: number; from: string; to: string } | null = null;
  let runStart = 0;
  for (let i = 0; i < days.length; i++) {
    if (i > 0 && addDays(days[i - 1], 1) !== days[i]) runStart = i;
    const length = i - runStart + 1;
    if (!best || length > best.days) best = { days: length, from: days[runStart], to: days[i] };
  }
  return best && best.days >= MIN_STREAK ? best : null;
}

/** The month with the highest home-cooked share, among months with enough meals (ties: earlier). */
export function bestMonth(meals: WrappedMeal[]): Wrapped["bestMonth"] {
  const months = Array.from({ length: 12 }, () => ({ cooked: 0, total: 0 }));
  for (const meal of meals) {
    const m = months[Number(meal.eatenOn.slice(5, 7)) - 1];
    m.total += 1;
    if (meal.kind === "cooked") m.cooked += 1;
  }
  let best: Wrapped["bestMonth"] = null;
  months.forEach((m, i) => {
    if (m.total < MIN_MONTH_MEALS) return;
    // Compare shares without rounding: a/b > c/d ⇔ a·d > c·b.
    if (!best || m.cooked * best.total > best.cooked * m.total) best = { month: i + 1, ...m };
  });
  return best;
}

/**
 * Weeks within the Tasties allowance: finished Monday-to-Sunday weeks that
 * start in the year, from the week of the year's first meal (before that
 * there was nothing to keep track of), each judged by its own allowance. The
 * week in progress isn't judged yet. `meals` must include meals out eaten in
 * the first days of the next year, for a week that starts in late December.
 */
export function tastiesWeeks(
  meals: WrappedMeal[],
  history: AllowanceChange[],
  year: number,
  today: string
): Wrapped["tasties"] {
  const inYear = meals.filter((m) => m.eatenOn >= yearStart(year) && m.eatenOn <= yearEnd(year));
  if (inYear.length === 0) return null;
  const firstMeal = inYear.reduce((min, m) => (m.eatenOn < min ? m.eatenOn : min), inYear[0].eatenOn);
  const used = tastiesByWeek(meals);

  // The first Monday on or after Jan 1 that's also on or after the first meal's week.
  let week = weekStartOf(firstMeal);
  if (week < yearStart(year)) week = addDays(week, 7);
  let weeks = 0;
  let within = 0;
  for (; week <= yearEnd(year) && addDays(week, 6) < today; week = addDays(week, 7)) {
    weeks += 1;
    if ((used.get(week) ?? 0) <= allowanceForWeek(history, week)) within += 1;
  }
  return weeks === 0 ? null : { within, weeks };
}

/**
 * The cat's shape on January 1 (or the household's first meal, if later) and
 * at the end of the year (or today), from the household's meals. Null when the
 * household had no meals by then.
 */
export function catJourney(
  householdMeals: { kind: "cooked" | "out"; eatenOn: string }[],
  year: number,
  today: string
): CatJourney | null {
  const end = today < yearEnd(year) ? today : yearEnd(year);
  const eaten = householdMeals.map((m) => m.eatenOn).filter((d) => d <= end).sort();
  if (eaten.length === 0) return null;
  const start = eaten[0] > yearStart(year) ? eaten[0] : yearStart(year);
  if (start > end) return null;
  return {
    from: { date: start, shape: shapeOn(householdMeals, start) },
    to: { date: end, shape: shapeOn(householdMeals, end) },
  };
}

/** A friendly caption for the cat's journey, e.g. "Neko went from Noodle to Mochi. Worth it." */
export function journeyCaption(catName: string, journey: CatJourney): string {
  const from = SHAPES[journey.from.shape];
  const to = SHAPES[journey.to.shape];
  if (journey.to.shape > journey.from.shape) return `${catName} went from ${from} to ${to}. Worth it.`;
  if (journey.to.shape < journey.from.shape) return `${catName} went from ${from} to ${to}. Look at those zoomies.`;
  return `${catName} stayed a ${to} all year. Consistency is key.`;
}

export const CUISINE_TITLES: Partial<Record<Cuisine, string>> = {
  Japanese: "Ramen Royalty",
  Chinese: "Dumpling Dynasty",
  Korean: "Kimchi Captain",
  Thai: "Pad Thai Pro",
  Vietnamese: "Pho Fanatic",
  Indian: "Curry Connoisseur",
  "Middle Eastern": "Falafel Fan",
  Mediterranean: "Olive Oil Oracle",
  Italian: "Pasta Prodigy",
  French: "Croissant Count",
  Mexican: "Taco Titan",
  "Latin American": "Empanada Enthusiast",
  American: "Burger Baron",
};

/**
 * The year's title, by rules in order: standout habits, then a cuisine that's
 * 30%+ of known cuisines, then the cat's final shape at either extreme, then
 * the home-cooked share.
 */
export function wrappedTitle(w: Omit<Wrapped, "title">): string {
  if (w.streak && w.streak.days >= STREAK_MASTER_DAYS) return "Streak Master";
  const topFavorite = Math.max(w.favoriteCooked?.count ?? 0, w.favoriteOut?.count ?? 0);
  if (topFavorite >= HABIT_COUNT) return "Creature of Habit";
  if (w.cuisines) {
    const top = w.cuisines.counts[0];
    const title = CUISINE_TITLES[top.cuisine];
    if (title && top.count >= CUISINE_TITLE_SHARE * w.cuisines.known) return title;
  }
  if (w.journey?.to.shape === 0) return "Noodle Whisperer";
  if (w.journey?.to.shape === 4) return "Proud Bao Parent";
  if (w.homeShare >= 80) return "Home Chef";
  if (w.homeShare >= 60) return "Kitchen Regular";
  if (w.homeShare >= 40) return "Balanced Eater";
  if (w.homeShare >= 20) return "Out-and-About";
  return "Takeout Connoisseur";
}

/**
 * The whole Wrapped for `year`. `meals` are the user's own meals eaten in the
 * year (plus the first days of the next, for Tasties); `householdMeals` feed
 * the cat; `today` is the viewer's today.
 */
export function buildWrapped(input: {
  year: number;
  today: string;
  meals: WrappedMeal[];
  allowances: AllowanceChange[];
  householdMeals: { kind: "cooked" | "out"; eatenOn: string }[];
}): Wrapped {
  const { year, today } = input;
  const meals = input.meals.filter((m) => m.eatenOn >= yearStart(year) && m.eatenOn <= yearEnd(year));
  const cooked = meals.filter((m) => m.kind === "cooked").length;
  const out = meals.length - cooked;
  const enough = meals.length >= MIN_WRAPPED_MEALS;

  const base: Omit<Wrapped, "title"> = {
    year,
    soFar: today <= yearEnd(year),
    total: meals.length,
    cooked,
    out,
    homeShare: percent(cooked, meals.length),
    enough,
    cuisines: enough ? cuisineCounts(meals) : null,
    favoriteCooked: enough ? favoriteMeal(meals.filter((m) => m.kind === "cooked")) : null,
    favoriteOut: enough ? favoriteMeal(meals.filter((m) => m.kind === "out")) : null,
    eatOutDay: enough ? eatOutWeekday(meals) : null,
    streak: enough ? longestStreak(meals) : null,
    bestMonth: enough ? bestMonth(meals) : null,
    tasties: enough ? tastiesWeeks(input.meals, input.allowances, year, today) : null,
    journey: enough ? catJourney(input.householdMeals, year, today) : null,
  };
  return { ...base, title: wrappedTitle(base) };
}

/** The years Wrapped can be opened for: the first meal's year through this year. */
export function wrappedYears(firstMealDate: string | null, today: string): number[] {
  const last = Number(today.slice(0, 4));
  const first = firstMealDate ? Number(firstMealDate.slice(0, 4)) : last;
  const years: number[] = [];
  for (let y = Math.min(first, last); y <= last; y++) years.push(y);
  return years;
}

/** The year the home page's Wrapped card is for: Dec 1–31 this year, Jan 1–31 last year, else none. */
export function homeWrappedYear(today: string): number | null {
  const year = Number(today.slice(0, 4));
  const month = today.slice(5, 7);
  if (month === "12") return year;
  if (month === "01") return year - 1;
  return null;
}
