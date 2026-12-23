import { describe, it, expect, beforeEach, afterAll } from "vitest";
import crypto from "node:crypto";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { dishSprites, households, meals, tastieAllowances, users } from "@/db/schema";
import type { DishSprite } from "@/app/cat/sprites";
import { getOrCreateCat } from "./cat";
import { getWrapped, getWrappedYears } from "./wrapped";

// Database tests for Nekonomi Wrapped (Issue #24), against the real database
// with throwaway vitest-wrapped-* users, deleted before and after.
const EMAILS = {
  a: "vitest-wrapped-a@nekonomi.local", // household 1
  b: "vitest-wrapped-b@nekonomi.local", // household 1
  outsider: "vitest-wrapped-outsider@nekonomi.local", // no household
};
let ids: Record<keyof typeof EMAILS, string>;

const SPRITE: DishSprite = { palette: ["#000000"], rows: ["0".padEnd(16, "."), ...Array(15).fill(".".repeat(16))] };

async function cleanup() {
  await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
}

type Seed = { kind: "cooked" | "out"; name?: string | null; eatenOn: string; cuisine?: "Italian" | "Thai" | "Unknown" };
async function seed(userId: string, list: Seed[]) {
  await db.insert(meals).values(
    list.map((m) => ({ userId, kind: m.kind, name: m.name ?? null, eatenOn: m.eatenOn, cuisine: m.cuisine ?? "Unknown" }))
  );
}
// n meals on consecutive days from `from`.
const run = (n: number, from: string, make: (d: string) => Seed): Seed[] =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return make(d.toISOString().slice(0, 10));
  });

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
    .values({ name: "Vitest Wrapped", createdBy: ids.a, inviteCode: crypto.randomBytes(4).toString("hex") })
    .returning();
  await db.update(users).set({ householdId: household.id }).where(inArray(users.id, [ids.a, ids.b]));
});

afterAll(cleanup);

describe("getWrapped", () => {
  it("counts only your own meals in the year", async () => {
    await seed(ids.a, [
      ...run(8, "2026-03-01", (d) => ({ kind: "cooked", name: "Risotto", eatenOn: d, cuisine: "Italian" })),
      ...run(4, "2026-05-01", (d) => ({ kind: "out", name: "Thai place", eatenOn: d, cuisine: "Thai" })),
      { kind: "cooked", eatenOn: "2025-12-31" }, // last year
    ]);
    await seed(ids.b, run(20, "2026-03-01", (d) => ({ kind: "out", name: "Burger", eatenOn: d }))); // housemate's
    await seed(ids.outsider, run(20, "2026-03-01", (d) => ({ kind: "out", eatenOn: d })));

    const { wrapped } = await getWrapped(ids.a, 2026, "2026-12-01");
    expect(wrapped).toMatchObject({
      total: 12,
      cooked: 8,
      out: 4,
      homeShare: 67,
      soFar: true,
      favoriteCooked: { name: "Risotto", count: 8 },
      favoriteOut: { name: "Thai place", count: 4 },
      cuisines: { top: "Italian", known: 12 },
      title: "Pasta Prodigy",
    });
  });

  it("uses the household's meals for the cat's journey", async () => {
    await seed(ids.a, run(10, "2026-01-01", (d) => ({ kind: "cooked", eatenOn: d })));
    // The housemate eats out every day of June: the shared cat ends up a Bao.
    await seed(ids.b, run(28, "2026-06-03", (d) => ({ kind: "out", eatenOn: d })));
    await seed(ids.outsider, run(28, "2026-01-01", (d) => ({ kind: "out", eatenOn: d })));

    const { wrapped } = await getWrapped(ids.a, 2026, "2026-06-30");
    expect(wrapped?.journey).toEqual({
      from: { date: "2026-01-01", shape: 2 }, // only 1 meal by Jan 1: too few for a shape
      to: { date: "2026-06-30", shape: 4 },
    });
  });

  it("judges Tasties by your own allowance only", async () => {
    // 2026-01-05 is a Monday: 2 meals out a week for two weeks, allowance 1 from the second.
    await seed(ids.a, [
      ...run(8, "2026-01-05", (d) => ({ kind: "cooked", eatenOn: d })),
      { kind: "out", eatenOn: "2026-01-06" },
      { kind: "out", eatenOn: "2026-01-07" },
      { kind: "out", eatenOn: "2026-01-13" },
      { kind: "out", eatenOn: "2026-01-14" },
    ]);
    await db.insert(tastieAllowances).values([
      { userId: ids.a, weekStart: "2026-01-12", allowance: 1 },
      { userId: ids.b, weekStart: "2026-01-05", allowance: 0 }, // someone else's
    ]);
    const { wrapped } = await getWrapped(ids.a, 2026, "2026-01-20");
    expect(wrapped?.tasties).toEqual({ within: 1, weeks: 2 });
  });

  it("shows the favorite dish's drawing, from the shared cat", async () => {
    await seed(ids.a, run(10, "2026-02-01", (d) => ({ kind: "cooked", name: "Pad Thai", eatenOn: d })));
    const cat = await getOrCreateCat(ids.b);
    await db.insert(dishSprites).values({ catId: cat.id, nameKey: "pad thai", status: "drawn", sprite: SPRITE });

    const view = await getWrapped(ids.a, 2026, "2026-03-01");
    expect(view.favoriteSprite).toEqual(SPRITE);
    expect(view.cat.name).toBe("Neko");
  });

  it("says there isn't enough with fewer than 10 meals, and nothing outside your years", async () => {
    await seed(ids.a, run(9, "2025-06-01", (d) => ({ kind: "cooked", name: "Soup", eatenOn: d })));
    const thin = await getWrapped(ids.a, 2025, "2026-03-01");
    expect(thin.wrapped).toMatchObject({ total: 9, enough: false, soFar: false, favoriteCooked: null });

    expect((await getWrapped(ids.a, 2024, "2026-03-01")).wrapped).toBeNull();
    expect((await getWrapped(ids.a, 2027, "2026-03-01")).wrapped).toBeNull();
  });
});

describe("getWrappedYears", () => {
  it("runs from your own first meal's year to this year", async () => {
    await seed(ids.a, [{ kind: "cooked", eatenOn: "2024-08-01" }]);
    await seed(ids.b, [{ kind: "cooked", eatenOn: "2020-01-01" }]); // a housemate's older meal doesn't count
    expect(await getWrappedYears(ids.a, "2026-03-01")).toEqual([2024, 2025, 2026]);
    expect(await getWrappedYears(ids.outsider, "2026-03-01")).toEqual([2026]);
  });
});
