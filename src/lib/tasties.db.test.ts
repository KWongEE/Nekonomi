import { describe, it, expect, beforeEach, afterAll } from "vitest";
import crypto from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { households, meals, tastieAllowances, users } from "@/db/schema";
import { getWeekTasties, saveTastieAllowance } from "./tasties";

// Database tests for Tasties (Issue #20), against the real database with
// throwaway vitest-tasties-* users, deleted before and after.
const EMAILS = {
  a: "vitest-tasties-a@nekonomi.local", // household 1
  b: "vitest-tasties-b@nekonomi.local", // household 1
  outsider: "vitest-tasties-outsider@nekonomi.local", // no household
};

let ids: Record<keyof typeof EMAILS, string>;

// Fixed weeks: Monday Dec 14, Dec 21 and Dec 28, 2026.
const W1 = "2026-12-14";
const W2 = "2026-12-21";
const W3 = "2026-12-28";

async function cleanup() {
  // Users cascade to their meals and allowances; the household goes with its creator.
  await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
}

async function addMeals(userId: string, rows: [kind: "cooked" | "out", eatenOn: string][]) {
  await db.insert(meals).values(rows.map(([kind, eatenOn]) => ({ userId, kind, eatenOn, cuisine: "Unknown" as const })));
}

beforeEach(async () => {
  await cleanup();
  ids = { a: crypto.randomUUID(), b: crypto.randomUUID(), outsider: crypto.randomUUID() };
  await db.insert(users).values([
    { id: ids.a, name: "Alex Vitest", email: EMAILS.a },
    { id: ids.b, name: "Blair Vitest", email: EMAILS.b },
    { id: ids.outsider, name: "Outsider Vitest", email: EMAILS.outsider },
  ]);
  const [household] = await db
    .insert(households)
    .values({ name: "Vitest Tasties", createdBy: ids.a, inviteCode: crypto.randomBytes(4).toString("hex") })
    .returning();
  await db.update(users).set({ householdId: household.id }).where(inArray(users.id, [ids.a, ids.b]));
});

afterAll(cleanup);

describe("counting Tasties", () => {
  it("counts only the user's own meals out, by the week they were eaten", async () => {
    await addMeals(ids.a, [
      ["out", "2026-12-21"], // Monday
      ["out", "2026-12-27"], // Sunday, same week
      ["cooked", "2026-12-23"], // home-cooked never counts
      ["out", "2026-12-28"], // Monday, next week
    ]);
    await addMeals(ids.b, [["out", "2026-12-22"]]);
    await addMeals(ids.outsider, [["out", "2026-12-22"]]);

    const weeks = await getWeekTasties(ids.a, "mine", [W2, W3]);
    expect(weeks.get(W2)).toEqual([{ userId: ids.a, name: "You", used: 2, allowance: 4 }]);
    expect(weeks.get(W3)).toEqual([{ userId: ids.a, name: "You", used: 1, allowance: 4 }]);
  });

  it("shows every household member, the user first, and nobody outside it", async () => {
    await addMeals(ids.b, [["out", "2026-12-22"]]);
    await addMeals(ids.outsider, [["out", "2026-12-22"]]);
    await saveTastieAllowance(ids.b, "2026-12-22", 2);

    const week = (await getWeekTasties(ids.a, "household", [W2])).get(W2);
    expect(week).toEqual([
      { userId: ids.a, name: "You", used: 0, allowance: 4 },
      { userId: ids.b, name: "Blair", used: 1, allowance: 2 },
    ]);
  });

  it("treats any day of a week as that week", async () => {
    const weeks = await getWeekTasties(ids.a, "mine", ["2026-12-24"]);
    expect([...weeks.keys()]).toEqual([W2]);
  });
});

describe("changing the allowance", () => {
  it("takes effect from the current week and leaves earlier weeks alone", async () => {
    expect(await saveTastieAllowance(ids.a, "2026-12-23", 6)).toBe(true);

    const weeks = await getWeekTasties(ids.a, "mine", [W1, W2, W3]);
    expect(weeks.get(W1)![0].allowance).toBe(4);
    expect(weeks.get(W2)![0].allowance).toBe(6);
    expect(weeks.get(W3)![0].allowance).toBe(6);
  });

  it("keeps each past week's own allowance after later changes", async () => {
    await saveTastieAllowance(ids.a, "2026-12-15", 2);
    await saveTastieAllowance(ids.a, "2026-12-29", 7);

    const weeks = await getWeekTasties(ids.a, "mine", [W1, W2, W3]);
    expect([W1, W2, W3].map((w) => weeks.get(w)![0].allowance)).toEqual([2, 2, 7]);
  });

  it("carries a change from before the weeks asked for", async () => {
    await saveTastieAllowance(ids.a, "2026-12-15", 2);
    const weeks = await getWeekTasties(ids.a, "mine", [W3]);
    expect(weeks.get(W3)![0].allowance).toBe(2);
  });

  it("replaces an earlier change in the same week", async () => {
    await saveTastieAllowance(ids.a, "2026-12-21", 3);
    await saveTastieAllowance(ids.a, "2026-12-27", 0);

    const rows = await db.select().from(tastieAllowances).where(eq(tastieAllowances.userId, ids.a));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ weekStart: W2, allowance: 0 });
  });

  it("only changes the user's own allowance", async () => {
    await saveTastieAllowance(ids.a, "2026-12-23", 9);
    const week = (await getWeekTasties(ids.b, "household", [W2])).get(W2)!;
    expect(week.find((p) => p.userId === ids.b)!.allowance).toBe(4);
    expect(week.find((p) => p.userId === ids.a)!.allowance).toBe(9);
  });

  it("rejects allowances outside 0 to 21 and bad dates", async () => {
    expect(await saveTastieAllowance(ids.a, "2026-12-23", 22)).toBe(false);
    expect(await saveTastieAllowance(ids.a, "2026-12-23", -1)).toBe(false);
    expect(await saveTastieAllowance(ids.a, "2026-12-23", 1.5)).toBe(false);
    expect(await saveTastieAllowance(ids.a, "not a date", 3)).toBe(false);
    expect(await db.select().from(tastieAllowances).where(eq(tastieAllowances.userId, ids.a))).toHaveLength(0);
  });
});
