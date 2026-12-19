// The cat's page (Issue #18). For now it holds the meal log; the Nekonomi cat
// itself moves in above it in Issue #21.
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { HomeLink } from "@/components/HomeLink";
import { getMealLog } from "./actions";
import { DeleteMealButton } from "./DeleteMealButton";
import { MEAL_LOG_PAGE, formatMealDate, mealDisplayName } from "./meals";

export const metadata = {
  title: "Meal Log — Nekonomi",
  description: "Everything you and your household have eaten.",
};

export default async function CatPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const params = await searchParams;
  const view = params.view === "household" ? "household" : "mine";
  const shown = Math.min(Math.max(Number(params.show) || MEAL_LOG_PAGE, MEAL_LOG_PAGE), 1000);
  const { entries, hasMore } = await getMealLog(view, shown);
  const currentYear = new Date().getUTCFullYear();

  const href = (next: { view?: string; show?: number }) => {
    const query = new URLSearchParams();
    const nextView = next.view ?? view;
    const nextShow = next.show ?? MEAL_LOG_PAGE;
    if (nextView === "household") query.set("view", "household");
    if (nextShow !== MEAL_LOG_PAGE) query.set("show", String(nextShow));
    const text = query.toString();
    return text ? `/cat?${text}` : "/cat";
  };

  const tabClass = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      active ? "bg-amber-400 text-slate-900" : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
    }`;

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100">
      <div className="mx-auto max-w-2xl space-y-8">
        <HomeLink />

        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">🐱 Meal Log</h1>
          <p className="mt-1 text-sm text-slate-400">
            Every meal you log, cooked at home or eaten out. The Nekonomi cat moves in here soon.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-3">
            <h2 className="text-sm font-semibold text-slate-300">
              {view === "household" ? "Household meals" : "Your meals"}
            </h2>
            <nav className="flex gap-1" aria-label="Whose meals">
              <Link href={href({ view: "mine" })} className={tabClass(view === "mine")}>
                Mine
              </Link>
              <Link href={href({ view: "household" })} className={tabClass(view === "household")}>
                Household
              </Link>
            </nav>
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
                    <span className="w-28 shrink-0 text-xs text-slate-500">
                      {formatMealDate(meal.eatenOn, currentYear)}
                    </span>
                    <span className="flex-1 text-sm text-slate-100">{name}</span>
                    {view === "household" && (
                      <span className="text-xs text-slate-500">{meal.loggedBy}</span>
                    )}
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
                href={href({ show: shown + MEAL_LOG_PAGE })}
                scroll={false}
                className="text-sm text-amber-300 underline underline-offset-4"
              >
                Show more
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
