import { describe, it, expect, beforeEach, afterAll } from "vitest";
import crypto from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { cats, households, meals, users } from "@/db/schema";
import { getCatView, getOrCreateCat, renameCat, setCatCoat } from "./cat";

// Database tests for the Nekonomi cat (Issue #21), against the real database
// with throwaway vitest-cat-* users, deleted before and after.
const EMAILS = {
  a: "vitest-cat-a@nekonomi.local", // household 1
  b: "vitest-cat-b@nekonomi.local", // household 1
  outsider: "vitest-cat-outsider@nekonomi.local", // no household
};

let ids: Record<keyof typeof EMAILS, string>;
let householdId: string;

const TODAY = "2026-12-23";
const NOW = new Date("2026-12-23T18:00:00Z");
const HOUR = 60 * 60 * 1000;

async function cleanup() {
  // Users cascade to their meals and solo cats; the household (and its cat) goes with its creator.
  await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
}

async function addMeal(userId: string, kind: "cooked" | "out", eatenOn: string, loggedHoursAgo = 100) {
  await db
    .insert(meals)
    .values({ userId, kind, eatenOn, cuisine: "Unknown", createdOn: new Date(NOW.getTime() - loggedHoursAgo * HOUR) });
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
    .values({ name: "Vitest Cat", createdBy: ids.a, inviteCode: crypto.randomBytes(4).toString("hex") })
    .returning();
  householdId = household.id;
  await db.update(users).set({ householdId }).where(inArray(users.id, [ids.a, ids.b]));
});

afterAll(cleanup);

describe("whose cat", () => {
  it("gives a household one shared cat, named Neko by default", async () => {
    const [a, b] = [await getOrCreateCat(ids.a), await getOrCreateCat(ids.b)];
    expect(a.id).toBe(b.id);
    expect(a).toMatchObject({ householdId, userId: null, name: "Neko", coat: "orange" });
  });

  it("gives someone without a household their own cat", async () => {
    const mine = await getOrCreateCat(ids.outsider);
    expect(mine).toMatchObject({ userId: ids.outsider, householdId: null });
    expect(mine.id).not.toBe((await getOrCreateCat(ids.a)).id);
  });

  it("makes only one cat when asked for it at once", async () => {
    const results = await Promise.all([getOrCreateCat(ids.a), getOrCreateCat(ids.b), getOrCreateCat(ids.a)]);
    expect(new Set(results.map((c) => c.id)).size).toBe(1);
    expect(await db.select().from(cats).where(eq(cats.householdId, householdId))).toHaveLength(1);
  });

  it("shares the household's cat after joining, and keeps the solo cat for when you leave", async () => {
    await renameCat(ids.outsider, "Solo");
    await setCatCoat(ids.outsider, "black");

    await db.update(users).set({ householdId }).where(eq(users.id, ids.outsider));
    expect((await getOrCreateCat(ids.outsider)).id).toBe((await getOrCreateCat(ids.a)).id);

    await db.update(users).set({ householdId: null }).where(eq(users.id, ids.outsider));
    expect(await getOrCreateCat(ids.outsider)).toMatchObject({ name: "Solo", coat: "black", userId: ids.outsider });
  });

  it("refuses a cat with no owner or two owners", async () => {
    await expect(db.insert(cats).values({})).rejects.toThrow();
    await expect(db.insert(cats).values({ householdId, userId: ids.outsider })).rejects.toThrow();
  });
});

describe("name and coat", () => {
  it("can be changed by anyone who shares the cat", async () => {
    expect(await renameCat(ids.b, "  Mochi  ")).toBe(true);
    expect(await setCatCoat(ids.b, "calico")).toBe(true);
    expect(await getOrCreateCat(ids.a)).toMatchObject({ name: "Mochi", coat: "calico" });
    expect((await getOrCreateCat(ids.outsider)).name).toBe("Neko");
  });

  it("rejects bad names and coats", async () => {
    expect(await renameCat(ids.a, "")).toBe(false);
    expect(await renameCat(ids.a, "x".repeat(21))).toBe(false);
    expect(await setCatCoat(ids.a, "purple")).toBe(false);
    expect(await getOrCreateCat(ids.a)).toMatchObject({ name: "Neko", coat: "orange" });
  });
});

describe("hunger", () => {
  it("is empty before any meal", async () => {
    expect(await getCatView(ids.a, TODAY, NOW)).toMatchObject({ lastFedAt: null, level: 0 });
  });

  it("comes from the household's latest meal logged, by anyone in it", async () => {
    await addMeal(ids.a, "cooked", "2026-12-20", 60);
    await addMeal(ids.b, "out", "2026-12-21", 2); // logged 2 hours ago
    await addMeal(ids.outsider, "out", TODAY, 0); // not this household
    const view = await getCatView(ids.a, TODAY, NOW);
    expect(view.level).toBe(3);
    expect(view.lastFedAt?.getTime()).toBe(NOW.getTime() - 2 * HOUR);
  });

  it("goes by when a meal was logged, not the date it was eaten", async () => {
    // Eaten a week ago, logged just now: the cat is fed.
    await addMeal(ids.a, "cooked", "2026-12-16", 0.5);
    expect((await getCatView(ids.a, TODAY, NOW)).level).toBe(3);
  });

  it("is hungry 48 hours after the last meal", async () => {
    await addMeal(ids.a, "cooked", "2026-12-21", 48);
    expect((await getCatView(ids.b, TODAY, NOW)).level).toBe(0);
  });
});

describe("shape", () => {
  it("comes from the household's meals in the last 28 days", async () => {
    for (let i = 0; i < 4; i++) await addMeal(ids.a, "out", "2026-12-10");
    for (let i = 0; i < 4; i++) await addMeal(ids.b, "out", "2026-12-20");
    await addMeal(ids.b, "cooked", "2026-12-22");
    // Not counted: too old, in the future, or another household's.
    for (let i = 0; i < 5; i++) await addMeal(ids.a, "cooked", "2026-11-25");
    await addMeal(ids.a, "cooked", "2026-12-24");
    for (let i = 0; i < 5; i++) await addMeal(ids.outsider, "cooked", "2026-12-20");

    const view = await getCatView(ids.a, TODAY, NOW);
    expect(view).toMatchObject({ cooked: 1, out: 8, shape: 4 });
  });

  it("makes a solo cat fit from its own home cooking", async () => {
    for (let i = 0; i < 6; i++) await addMeal(ids.outsider, "cooked", "2026-12-20");
    expect((await getCatView(ids.outsider, TODAY, NOW)).shape).toBe(0);
  });

  it("stays a Dumpling with too few meals", async () => {
    for (let i = 0; i < 4; i++) await addMeal(ids.a, "out", "2026-12-20");
    expect((await getCatView(ids.a, TODAY, NOW)).shape).toBe(2);
  });
});
