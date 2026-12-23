import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";
import crypto from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { households, meals, users } from "@/db/schema";

// Database tests for meal cuisines (Issue #23). Claude and sign-in are faked;
// the queries run against the real database with throwaway vitest-cuisine-*
// users that are deleted before and after.
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// Run after() callbacks straight away, but keep their promises to await.
const pendingAfter: Promise<unknown>[] = [];
vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => pendingAfter.push(task()) }));
vi.mock("@/lib/cuisine-classifier", () => ({ MAX_NAMES_PER_CALL: 10, classifyCuisines: vi.fn() }));
// Dish drawings (Issue #25) run in after() too; never call the real Claude here.
vi.mock("@/lib/sprite-drawer", () => ({ drawDishSprite: vi.fn(async () => null) }));

const { auth } = await import("@/auth");
const { classifyCuisines } = await import("@/lib/cuisine-classifier");
const { tagMealCuisines, DAILY_CUISINE_LIMIT } = await import("./meal-cuisine");
const { logMeal, setMealCuisine } = await import("@/app/cat/actions");

const EMAILS = {
  a: "vitest-cuisine-a@nekonomi.local", // household 1
  b: "vitest-cuisine-b@nekonomi.local", // household 1
  outsider: "vitest-cuisine-outsider@nekonomi.local",
};
let ids: Record<keyof typeof EMAILS, string>;
const today = new Date().toISOString().slice(0, 10);

function signInAs(userId: string | null) {
  vi.mocked(auth).mockResolvedValue((userId ? { user: { id: userId } } : null) as never);
}

/** Fake Claude: answers by looking each name up in `answers` (null if missing). */
function claudeAnswers(answers: Record<string, string | null>) {
  vi.mocked(classifyCuisines).mockImplementation(async (names) =>
    names.map((n) => (answers[n] ?? null) as never)
  );
}

async function settle() {
  await Promise.all(pendingAfter.splice(0));
}

async function mealsOf(userId: string) {
  return db.select().from(meals).where(eq(meals.userId, userId)).orderBy(meals.name);
}

async function addMeals(userId: string, names: (string | null)[], extra: Partial<typeof meals.$inferInsert> = {}) {
  await db.insert(meals).values(names.map((name) => ({ userId, kind: "out" as const, name, eatenOn: today, ...extra })));
}

async function cleanup() {
  await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
}

beforeEach(async () => {
  await cleanup();
  vi.mocked(classifyCuisines).mockReset();
  claudeAnswers({});
  ids = { a: crypto.randomUUID(), b: crypto.randomUUID(), outsider: crypto.randomUUID() };
  await db.insert(users).values([
    { id: ids.a, name: "Alex Vitest", email: EMAILS.a },
    { id: ids.b, name: "Blair Vitest", email: EMAILS.b },
    { id: ids.outsider, name: "Outsider Vitest", email: EMAILS.outsider },
  ]);
  const [household] = await db
    .insert(households)
    .values({ name: "Vitest Cuisine", createdBy: ids.a, inviteCode: crypto.randomBytes(4).toString("hex") })
    .returning();
  await db.update(users).set({ householdId: household.id }).where(inArray(users.id, [ids.a, ids.b]));
});

afterAll(cleanup);

describe("logging a meal", () => {
  it("asks Claude for a named meal's cuisine after saving it", async () => {
    claudeAnswers({ Ramen: "Japanese" });
    signInAs(ids.a);
    expect(await logMeal({ kind: "out", name: "Ramen", eatenOn: today, today })).toMatchObject({ ok: true, kind: "out" });
    await settle();
    const [meal] = await mealsOf(ids.a);
    expect(meal).toMatchObject({ cuisine: "Japanese", cuisineByUser: false });
    expect(meal.cuisineCheckedOn).not.toBeNull();
    expect(classifyCuisines).toHaveBeenCalledWith(["Ramen"]);
  });

  it("marks an unnamed meal Unknown without calling Claude", async () => {
    signInAs(ids.a);
    await logMeal({ kind: "cooked", name: "", eatenOn: today, today });
    await settle();
    expect((await mealsOf(ids.a))[0].cuisine).toBe("Unknown");
    expect(classifyCuisines).not.toHaveBeenCalled();
  });

  it("keeps the meal, with no cuisine, when Claude fails, and doesn't ask again", async () => {
    vi.mocked(classifyCuisines).mockResolvedValue([null]);
    signInAs(ids.a);
    await logMeal({ kind: "out", name: "Mystery", eatenOn: today, today });
    await settle();
    expect((await mealsOf(ids.a))[0]).toMatchObject({ name: "Mystery", cuisine: null });
    await tagMealCuisines(ids.a);
    expect(classifyCuisines).toHaveBeenCalledTimes(1);
  });
});

describe("the backfill", () => {
  it("tags up to 10 of your own named meals at a time, and only yours", async () => {
    claudeAnswers({ Tacos: "Mexican" });
    await addMeals(ids.a, Array.from({ length: 12 }, () => "Tacos"));
    await addMeals(ids.a, [null]);
    await addMeals(ids.b, ["Tacos"]);
    await tagMealCuisines(ids.a);
    const mine = await mealsOf(ids.a);
    expect(mine.filter((m) => m.cuisine === "Mexican")).toHaveLength(10);
    expect(mine.find((m) => m.name === null)?.cuisineCheckedOn).toBeNull();
    expect((await mealsOf(ids.b))[0].cuisine).toBeNull();
    await tagMealCuisines(ids.a);
    expect((await mealsOf(ids.a)).filter((m) => m.cuisine === "Mexican")).toHaveLength(12);
  });

  it("never sends the same meal twice when two requests run at once", async () => {
    claudeAnswers({ Pho: "Vietnamese" });
    await addMeals(ids.a, ["Pho", "Pho", "Pho"]);
    await Promise.all([tagMealCuisines(ids.a), tagMealCuisines(ids.a), tagMealCuisines(ids.a)]);
    const sent = vi.mocked(classifyCuisines).mock.calls.flatMap(([names]) => names);
    expect(sent).toHaveLength(3);
  });

  it("stops at the household's daily limit, counting every member", async () => {
    claudeAnswers({ Curry: "Indian" });
    await addMeals(ids.b, Array.from({ length: DAILY_CUISINE_LIMIT }, () => "Old"), {
      cuisine: "Other",
      cuisineCheckedOn: new Date(),
    });
    await addMeals(ids.a, ["Curry"]);
    await tagMealCuisines(ids.a);
    expect(classifyCuisines).not.toHaveBeenCalled();
    // Someone in another household isn't affected.
    await addMeals(ids.outsider, ["Curry"]);
    await tagMealCuisines(ids.outsider);
    expect((await mealsOf(ids.outsider))[0].cuisine).toBe("Indian");
  });
});

describe("changing a cuisine yourself", () => {
  it("saves your pick, and Claude never overwrites it", async () => {
    await addMeals(ids.a, ["Pizza"]);
    const [meal] = await mealsOf(ids.a);
    signInAs(ids.a);
    expect(await setMealCuisine(meal.id, "Italian")).toEqual({ ok: true });
    claudeAnswers({ Pizza: "American" });
    await tagMealCuisines(ids.a);
    expect((await mealsOf(ids.a))[0]).toMatchObject({ cuisine: "Italian", cuisineByUser: true });
    expect(classifyCuisines).not.toHaveBeenCalled();
  });

  it("keeps your pick if you change it while Claude is still working", async () => {
    await addMeals(ids.a, ["Bibimbap"]);
    const [meal] = await mealsOf(ids.a);
    signInAs(ids.a);
    vi.mocked(classifyCuisines).mockImplementation(async () => {
      await setMealCuisine(meal.id, "Korean");
      return ["Other"];
    });
    await tagMealCuisines(ids.a);
    expect((await mealsOf(ids.a))[0]).toMatchObject({ cuisine: "Korean", cuisineByUser: true });
  });

  it("only lets the person who logged a meal change it, and only to a listed cuisine", async () => {
    await addMeals(ids.a, ["Croissant"]);
    const [meal] = await mealsOf(ids.a);
    signInAs(ids.b);
    expect(await setMealCuisine(meal.id, "French")).toEqual({ ok: false });
    signInAs(ids.a);
    expect(await setMealCuisine(meal.id, "Klingon")).toEqual({ ok: false });
    expect(await setMealCuisine("not-a-uuid", "French")).toEqual({ ok: false });
    expect((await mealsOf(ids.a))[0]).toMatchObject({ cuisine: null, cuisineByUser: false });
  });
});
