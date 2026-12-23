import { describe, it, expect, beforeEach, afterAll } from "vitest";
import crypto from "node:crypto";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { households, meals, users } from "@/db/schema";
import { renameCat, setCatCoat } from "./cat";
import { getPastCatView } from "./past-cat";

// Database tests for the past cat in the Day view (Issue #26), against the
// real database with throwaway vitest-pastcat-* users, deleted before and after.
const EMAILS = {
  a: "vitest-pastcat-a@nekonomi.local", // household 1
  b: "vitest-pastcat-b@nekonomi.local", // household 1
  outsider: "vitest-pastcat-outsider@nekonomi.local", // no household
};

let ids: Record<keyof typeof EMAILS, string>;

// "Now" is Wednesday Dec 23, 2026, 10:00 in Los Angeles.
const TZ = "America/Los_Angeles";
const NOW = new Date("2026-12-23T18:00:00Z");

async function cleanup() {
  await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
}

async function addMeal(userId: string, kind: "cooked" | "out", eatenOn: string, loggedAt: string) {
  await db.insert(meals).values({ userId, kind, eatenOn, cuisine: "Unknown", createdOn: new Date(loggedAt) });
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
    .values({ name: "Vitest Past Cat", createdBy: ids.a, inviteCode: crypto.randomBytes(4).toString("hex") })
    .returning();
  await db.update(users).set({ householdId: household.id }).where(inArray(users.id, [ids.a, ids.b]));
});

afterAll(cleanup);

describe("which days have a cat", () => {
  it("shows no cat for a future day", async () => {
    await addMeal(ids.a, "cooked", "2026-12-20", "2026-12-20T20:00:00Z");
    expect(await getPastCatView(ids.a, "2026-12-24", TZ, NOW)).toEqual({ state: "future" });
  });

  it("uses the viewer's time zone for what 'future' means", async () => {
    // 18:00 UTC on Dec 23 is already Dec 24 in Tokyo.
    await addMeal(ids.a, "cooked", "2026-12-20", "2026-12-20T20:00:00Z");
    expect((await getPastCatView(ids.a, "2026-12-24", "Asia/Tokyo", NOW)).state).toBe("cat");
  });

  it("shows the empty state before the household's first meal, or with no meals at all", async () => {
    expect(await getPastCatView(ids.a, "2026-12-20", TZ, NOW)).toEqual({ state: "before-first-meal" });
    await addMeal(ids.b, "cooked", "2026-12-15", "2026-12-15T20:00:00Z");
    expect(await getPastCatView(ids.a, "2026-12-14", TZ, NOW)).toEqual({ state: "before-first-meal" });
    expect((await getPastCatView(ids.a, "2026-12-15", TZ, NOW)).state).toBe("cat");
  });

  it("ignores another household's meals for the first meal", async () => {
    await addMeal(ids.outsider, "cooked", "2026-12-01", "2026-12-01T20:00:00Z");
    await addMeal(ids.a, "cooked", "2026-12-15", "2026-12-15T20:00:00Z");
    expect((await getPastCatView(ids.a, "2026-12-10", TZ, NOW)).state).toBe("before-first-meal");
  });
});

describe("hunger at midnight", () => {
  it("comes from the latest meal logged before that midnight, by anyone in the household", async () => {
    // Midnight at the end of Dec 20 in Los Angeles is Dec 21 08:00 UTC.
    await addMeal(ids.a, "cooked", "2026-12-18", "2026-12-18T20:00:00Z");
    await addMeal(ids.b, "out", "2026-12-20", "2026-12-21T04:00:00Z"); // 8 pm Dec 20 local
    expect(await getPastCatView(ids.a, "2026-12-20", TZ, NOW)).toMatchObject({ state: "cat", isToday: false, level: 3 });
  });

  it("doesn't count meals logged after that midnight, even if eaten that day", async () => {
    await addMeal(ids.a, "cooked", "2026-12-17", "2026-12-17T20:00:00Z");
    // Eaten Dec 20, logged the next morning.
    await addMeal(ids.a, "out", "2026-12-20", "2026-12-21T17:00:00Z");
    const view = await getPastCatView(ids.a, "2026-12-20", TZ, NOW);
    expect(view).toMatchObject({ state: "cat", level: 0, fedCount: 1 });
  });

  it("doesn't count another household's meals", async () => {
    await addMeal(ids.a, "cooked", "2026-12-15", "2026-12-15T20:00:00Z");
    await addMeal(ids.outsider, "cooked", "2026-12-20", "2026-12-21T04:00:00Z");
    expect(await getPastCatView(ids.a, "2026-12-20", TZ, NOW)).toMatchObject({ level: 0, fedCount: 0 });
  });
});

describe("shape and the day's meals", () => {
  it("takes the shape from the household's 28 days up to that day", async () => {
    // Five meals out in mid-November, by both members: a Bao back then.
    for (const d of ["2026-11-10", "2026-11-11", "2026-11-12"]) await addMeal(ids.a, "out", d, `${d}T20:00:00Z`);
    for (const d of ["2026-11-13", "2026-11-14"]) await addMeal(ids.b, "out", d, `${d}T20:00:00Z`);
    // Not counted for Nov 15: the day after, another household's, and too old for Dec 20.
    await addMeal(ids.a, "cooked", "2026-11-16", "2026-11-16T20:00:00Z");
    for (const d of ["2026-11-14", "2026-11-14", "2026-11-14"]) await addMeal(ids.outsider, "cooked", d, `${d}T20:00:00Z`);

    expect(await getPastCatView(ids.a, "2026-11-15", TZ, NOW)).toMatchObject({ shape: 4 });
    // By Dec 20 those meals are more than 28 days old: too few meals, a Dumpling.
    expect(await getPastCatView(ids.a, "2026-12-20", TZ, NOW)).toMatchObject({ shape: 2 });
  });

  it("counts the household's meals eaten that day", async () => {
    await addMeal(ids.a, "cooked", "2026-12-20", "2026-12-20T16:00:00Z");
    await addMeal(ids.b, "out", "2026-12-20", "2026-12-21T03:00:00Z");
    await addMeal(ids.b, "cooked", "2026-12-19", "2026-12-19T20:00:00Z");
    expect(await getPastCatView(ids.a, "2026-12-20", TZ, NOW)).toMatchObject({ fedCount: 2 });
  });

  it("uses the cat's current name and coat", async () => {
    await addMeal(ids.a, "cooked", "2026-12-10", "2026-12-10T20:00:00Z");
    await renameCat(ids.b, "Mochi");
    await setCatCoat(ids.b, "grey");
    expect(await getPastCatView(ids.a, "2026-12-10", TZ, NOW)).toMatchObject({ name: "Mochi", coat: "grey" });
  });
});

describe("today", () => {
  it("shows the cat as it is now", async () => {
    // Logged 2 hours ago: Full now, even though the day isn't over.
    await addMeal(ids.a, "cooked", "2026-12-23", "2026-12-23T16:00:00Z");
    expect(await getPastCatView(ids.a, "2026-12-23", TZ, NOW)).toMatchObject({ state: "cat", isToday: true, level: 3, fedCount: 1 });
  });
});
