import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";
import crypto from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { households, meals, users } from "@/db/schema";

// Database tests for the meal log (Issue #18): who sees and deletes which
// meals. Sign-in is faked; the queries run against the real database with
// throwaway vitest-meals-* users that are deleted before and after.
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// Cuisine tagging (Issue #23) is tested in meal-cuisine.db.test.ts; here it's
// switched off, so these tests never call Claude.
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/cuisine-classifier", () => ({ MAX_NAMES_PER_CALL: 10, classifyCuisines: vi.fn() }));

const { auth } = await import("@/auth");
const { logMeal, deleteMeal, getMealLog, getMealsBetween } = await import("./actions");

const EMAILS = {
  a: "vitest-meals-a@nekonomi.local", // household 1
  b: "vitest-meals-b@nekonomi.local", // household 1
  outsider: "vitest-meals-outsider@nekonomi.local", // no household
};

let ids: Record<keyof typeof EMAILS, string>;

function signInAs(userId: string | null) {
  vi.mocked(auth).mockResolvedValue((userId ? { user: { id: userId } } : null) as never);
}

// The server checks the browser's date against its own UTC date, so tests
// use the UTC date as "today".
const today = new Date().toISOString().slice(0, 10);

async function log(userId: string, kind: "cooked" | "out", name: string | null) {
  signInAs(userId);
  const result = await logMeal({ kind, name, eatenOn: today, today });
  expect(result).toMatchObject({ ok: true, kind });
}

async function cleanup() {
  // Deleting the users cascades to their meals; the household goes with its creator.
  await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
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
    .values({ name: "Vitest Meals", createdBy: ids.a, inviteCode: crypto.randomBytes(4).toString("hex") })
    .returning();
  await db.update(users).set({ householdId: household.id }).where(inArray(users.id, [ids.a, ids.b]));
});

afterAll(cleanup);

describe("logging meals", () => {
  it("saves a meal for the signed-in user", async () => {
    await log(ids.a, "out", "Ramen");
    const rows = await db.select().from(meals).where(eq(meals.userId, ids.a));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "out", name: "Ramen", eatenOn: today });
  });

  it("requires sign-in and rejects invalid input without saving", async () => {
    signInAs(null);
    expect(await logMeal({ kind: "out", name: null, eatenOn: today, today })).toMatchObject({ ok: false });
    signInAs(ids.a);
    expect(await logMeal({ kind: "dessert", name: null, eatenOn: today, today })).toMatchObject({ ok: false });
    expect(await logMeal({ kind: "out", name: null, eatenOn: "2000-01-01", today })).toMatchObject({ ok: false });
    expect(await db.select().from(meals).where(eq(meals.userId, ids.a))).toHaveLength(0);
  });
});

describe("reading the log", () => {
  beforeEach(async () => {
    await log(ids.a, "cooked", "A's stir fry");
    await log(ids.b, "out", "B's ramen");
    await log(ids.outsider, "out", "Outsider's pizza");
  });

  it("shows only your own meals by default", async () => {
    signInAs(ids.a);
    const { entries } = await getMealLog("mine", 30);
    expect(entries.map((e) => e.name)).toEqual(["A's stir fry"]);
    expect(entries[0]).toMatchObject({ loggedBy: "You", isMine: true });
  });

  it("shows the household's meals with who logged them, and never other households'", async () => {
    signInAs(ids.a);
    const { entries } = await getMealLog("household", 30);
    expect(entries.map((e) => [e.name, e.loggedBy, e.isMine]).sort()).toEqual([
      ["A's stir fry", "You", true],
      ["B's ramen", "Blair", false],
    ]);
  });

  it("shows a user without a household only their own meals, even in household view", async () => {
    signInAs(ids.outsider);
    const { entries } = await getMealLog("household", 30);
    expect(entries.map((e) => e.name)).toEqual(["Outsider's pizza"]);
  });

  it("pages the log and says when there's more", async () => {
    await log(ids.a, "out", "Second");
    signInAs(ids.a);
    expect(await getMealLog("mine", 1)).toMatchObject({ hasMore: true });
    expect((await getMealLog("mine", 2)).hasMore).toBe(false);
  });
});

describe("meals between two dates (Issue #22)", () => {
  // Inserted directly, since logging only allows the last 7 days.
  beforeEach(async () => {
    await db.insert(meals).values([
      { userId: ids.a, kind: "cooked", name: "Nov 30", eatenOn: "2026-11-30" },
      { userId: ids.a, kind: "out", name: "Dec 1", eatenOn: "2026-12-01" },
      { userId: ids.a, kind: "cooked", name: "Dec 31", eatenOn: "2026-12-31" },
      { userId: ids.a, kind: "out", name: "Jan 1", eatenOn: "2027-01-01" },
      { userId: ids.b, kind: "out", name: "B Dec 15", eatenOn: "2026-12-15" },
      { userId: ids.outsider, kind: "out", name: "Outsider Dec 15", eatenOn: "2026-12-15" },
    ]);
  });

  it("includes both end dates, oldest first, and nothing outside them", async () => {
    signInAs(ids.a);
    const entries = await getMealsBetween("mine", "2026-12-01", "2026-12-31");
    expect(entries.map((e) => e.name)).toEqual(["Dec 1", "Dec 31"]);
  });

  it("adds household members' meals in household view, never other households'", async () => {
    signInAs(ids.a);
    const entries = await getMealsBetween("household", "2026-12-01", "2026-12-31");
    expect(entries.map((e) => [e.name, e.loggedBy])).toEqual([
      ["Dec 1", "You"],
      ["B Dec 15", "Blair"],
      ["Dec 31", "You"],
    ]);
  });

  it("returns nothing for signed-out users, bad dates or ranges longer than a year", async () => {
    signInAs(null);
    expect(await getMealsBetween("mine", "2026-12-01", "2026-12-31")).toEqual([]);
    signInAs(ids.a);
    expect(await getMealsBetween("mine", "2026-12-31", "2026-12-01")).toEqual([]);
    expect(await getMealsBetween("mine", "2026-02-30", "2026-12-31")).toEqual([]);
    expect(await getMealsBetween("mine", "2025-01-01", "2026-12-31")).toEqual([]);
    expect(await getMealsBetween("mine", "2026-01-01", "2026-12-31")).toHaveLength(3);
  });
});

describe("deleting meals", () => {
  it("lets you delete your own meal", async () => {
    await log(ids.a, "cooked", "Mistake");
    const [meal] = await db.select().from(meals).where(eq(meals.userId, ids.a));
    expect(await deleteMeal(meal.id)).toEqual({ ok: true });
    expect(await db.select().from(meals).where(eq(meals.id, meal.id))).toHaveLength(0);
  });

  it("doesn't let a household member delete someone else's meal", async () => {
    await log(ids.a, "cooked", "A's meal");
    const [meal] = await db.select().from(meals).where(eq(meals.userId, ids.a));
    signInAs(ids.b);
    expect(await deleteMeal(meal.id)).toEqual({ ok: false });
    expect(await db.select().from(meals).where(eq(meals.id, meal.id))).toHaveLength(1);
  });

  it("handles a malformed id without crashing", async () => {
    signInAs(ids.a);
    expect(await deleteMeal("not-a-uuid")).toEqual({ ok: false });
  });
});

