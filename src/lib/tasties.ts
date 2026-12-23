// Tasties (Issue #20) from the database, as plain helpers with no auth() or
// "use server", so the database tests can call them directly. The home page,
// the meal log and the setTastieAllowance action wrap them.
import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { meals, tastieAllowances, users } from "@/db/schema";
import { getHouseholdMemberIds } from "@/lib/household";
import { addDays } from "@/app/cat/meals";
import { isIsoDate } from "@/app/cat/periods";
import { allowanceForWeek, parseAllowance, tastiesByWeek, weekStartOf, type AllowanceChange } from "@/app/cat/tasties";

/** One person's Tasties for one week. */
export type TastieCount = { userId: string; name: string; used: number; allowance: number };

/**
 * Tasties used and allowed in each of the weeks starting `weekStarts`
 * (Mondays), for the user alone ("mine") or everyone in their household. The
 * user comes first, then the others by name.
 */
export async function getWeekTasties(
  userId: string,
  who: "mine" | "household",
  weekStarts: string[]
): Promise<Map<string, TastieCount[]>> {
  const result = new Map<string, TastieCount[]>();
  const weeks = [...new Set(weekStarts.map(weekStartOf))].sort();
  if (weeks.length === 0) return result;

  const memberIds = who === "household" ? await getHouseholdMemberIds(userId) : [userId];
  const from = weeks[0];
  const to = addDays(weeks.at(-1)!, 6);

  const [people, outMeals, history] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(inArray(users.id, memberIds)),
    db
      .select({ userId: meals.userId, kind: meals.kind, eatenOn: meals.eatenOn })
      .from(meals)
      .where(
        and(inArray(meals.userId, memberIds), eq(meals.kind, "out"), gte(meals.eatenOn, from), lte(meals.eatenOn, to))
      ),
    // Every change up to the last week: the latest one before `from` still applies.
    db
      .select({ userId: tastieAllowances.userId, weekStart: tastieAllowances.weekStart, allowance: tastieAllowances.allowance })
      .from(tastieAllowances)
      .where(and(inArray(tastieAllowances.userId, memberIds), lte(tastieAllowances.weekStart, to)))
      .orderBy(asc(tastieAllowances.weekStart)),
  ]);

  const firstName = (p: (typeof people)[number]) =>
    p.id === userId ? "You" : (p.name?.split(" ")[0] ?? p.email?.split("@")[0] ?? "Someone");
  const ordered = [...people].sort((a, b) =>
    a.id === userId ? -1 : b.id === userId ? 1 : firstName(a).localeCompare(firstName(b))
  );

  const countsByUser = new Map<string, Map<string, number>>();
  const historyByUser = new Map<string, AllowanceChange[]>();
  for (const person of ordered) {
    countsByUser.set(person.id, tastiesByWeek(outMeals.filter((m) => m.userId === person.id)));
    historyByUser.set(person.id, history.filter((h) => h.userId === person.id));
  }

  for (const week of weeks) {
    result.set(
      week,
      ordered.map((person) => ({
        userId: person.id,
        name: firstName(person),
        used: countsByUser.get(person.id)!.get(week) ?? 0,
        allowance: allowanceForWeek(historyByUser.get(person.id)!, week),
      }))
    );
  }
  return result;
}

/**
 * Set the user's allowance from the week containing `today` onward. Earlier
 * weeks keep theirs; a second change in the same week replaces the first.
 */
export async function saveTastieAllowance(userId: string, today: string, value: unknown): Promise<boolean> {
  const allowance = parseAllowance(value);
  if (allowance === null || !isIsoDate(today)) return false;
  const weekStart = weekStartOf(today);
  await db
    .insert(tastieAllowances)
    .values({ userId, weekStart, allowance })
    .onConflictDoUpdate({
      target: [tastieAllowances.userId, tastieAllowances.weekStart],
      set: { allowance, updatedOn: sql`now()` },
    });
  return true;
}
