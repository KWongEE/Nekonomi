import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";
import crypto from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { dishSprites, households, meals, users } from "@/db/schema";
import type { DishSprite } from "@/app/cat/sprites";

// Database tests for dish sprites (Issue #25), against the real database with
// throwaway vitest-sprites-* users, deleted before and after. Claude is faked.
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// Run after() tasks for real, but collect them so a test can wait for them.
const pendingAfter: Promise<unknown>[] = [];
vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => pendingAfter.push(task()) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/cuisine-classifier", () => ({ MAX_NAMES_PER_CALL: 10, classifyCuisines: vi.fn(async (n: string[]) => n.map(() => null)) }));
vi.mock("@/lib/sprite-drawer", () => ({ drawDishSprite: vi.fn() }));

const { auth } = await import("@/auth");
const { drawDishSprite } = await import("@/lib/sprite-drawer");
const { logMeal, getMealLog } = await import("@/app/cat/actions");
const { drawMissingSprites, DAILY_SPRITE_LIMIT, BACKFILL_PER_VISIT } = await import("./dish-sprites");
const { getCatView, getOrCreateCat } = await import("./cat");

const EMAILS = {
  a: "vitest-sprites-a@nekonomi.local", // household 1
  b: "vitest-sprites-b@nekonomi.local", // household 1
  outsider: "vitest-sprites-outsider@nekonomi.local", // no household
};
let ids: Record<keyof typeof EMAILS, string>;

const today = new Date().toISOString().slice(0, 10);
const SPRITE: DishSprite = { palette: ["#000000"], rows: ["0".padEnd(16, "."), ...Array(15).fill(".".repeat(16))] };

function signInAs(userId: string) {
  vi.mocked(auth).mockResolvedValue({ user: { id: userId } } as never);
}

async function settle() {
  await Promise.all(pendingAfter.splice(0));
}

async function log(userId: string, kind: "cooked" | "out", name: string | null) {
  signInAs(userId);
  const result = await logMeal({ kind, name, eatenOn: today, today });
  await settle();
  return result;
}

async function cleanup() {
  // Users cascade to their meals and solo cats; the household's cat (and its
  // sprites) goes with the household, which goes with its creator.
  await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
}

beforeEach(async () => {
  await cleanup();
  vi.mocked(drawDishSprite).mockReset().mockResolvedValue(SPRITE);
  ids = { a: crypto.randomUUID(), b: crypto.randomUUID(), outsider: crypto.randomUUID() };
  await db.insert(users).values([
    { id: ids.a, name: "Alex Vitest", email: EMAILS.a },
    { id: ids.b, name: "Blair Vitest", email: EMAILS.b },
    { id: ids.outsider, name: "Outsider Vitest", email: EMAILS.outsider },
  ]);
  const [household] = await db
    .insert(households)
    .values({ name: "Vitest Sprites", createdBy: ids.a, inviteCode: crypto.randomBytes(4).toString("hex") })
    .returning();
  await db.update(users).set({ householdId: household.id }).where(inArray(users.id, [ids.a, ids.b]));
});

afterAll(cleanup);

async function spriteRows(userId: string) {
  const cat = await getOrCreateCat(userId);
  return db.select().from(dishSprites).where(eq(dishSprites.catId, cat.id));
}

describe("drawing a logged dish", () => {
  it("draws a new home-cooked dish after logging, then reuses it for any spelling", async () => {
    const first = await log(ids.a, "cooked", "Pad Thai");
    expect(first).toMatchObject({ ok: true, sprite: null }); // still being drawn
    expect(drawDishSprite).toHaveBeenCalledWith("Pad Thai");

    const again = await log(ids.b, "cooked", "  pad   THAI ");
    expect(again).toMatchObject({ ok: true, sprite: SPRITE });
    expect(drawDishSprite).toHaveBeenCalledTimes(1);
  });

  it("never draws meals out or unnamed meals", async () => {
    await log(ids.a, "out", "Ramen");
    await log(ids.a, "cooked", null);
    expect(drawDishSprite).not.toHaveBeenCalled();
    expect(await spriteRows(ids.a)).toHaveLength(0);
  });

  it("tries a dish only once when the drawing fails, and keeps the meal", async () => {
    vi.mocked(drawDishSprite).mockResolvedValue(null);
    expect(await log(ids.a, "cooked", "Mystery stew")).toMatchObject({ ok: true });
    await log(ids.a, "cooked", "Mystery stew");
    await drawMissingSprites(ids.a);
    expect(drawDishSprite).toHaveBeenCalledTimes(1);
    expect(await spriteRows(ids.a)).toMatchObject([{ status: "failed", sprite: null }]);
    expect(await db.select().from(meals).where(eq(meals.userId, ids.a))).toHaveLength(2);
  });

  it("marks a drawing that throws as failed without breaking anything", async () => {
    vi.mocked(drawDishSprite).mockRejectedValue(new Error("boom"));
    await expect(drawMissingSprites(ids.a, ["Lasagna"])).resolves.toBeUndefined();
    expect(await spriteRows(ids.a)).toMatchObject([{ status: "failed" }]);
  });

  it("asks Claude once when two requests want the same dish at once", async () => {
    let release!: () => void;
    vi.mocked(drawDishSprite).mockImplementation(() => new Promise((r) => (release = () => r(SPRITE))));
    const both = Promise.all([drawMissingSprites(ids.a, ["Curry"]), drawMissingSprites(ids.b, ["curry"])]);
    await vi.waitFor(() => expect(drawDishSprite).toHaveBeenCalled());
    release();
    await both;
    expect(drawDishSprite).toHaveBeenCalledTimes(1);
  });
});

describe("the daily limit", () => {
  it("stops at 20 drawings a day for the household, counting only the last 24 hours", async () => {
    const cat = await getOrCreateCat(ids.a);
    const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await db.insert(dishSprites).values([
      ...Array.from({ length: DAILY_SPRITE_LIMIT - 1 }, (_, i) => ({ catId: cat.id, nameKey: `dish ${i}`, status: "drawn" as const })),
      { catId: cat.id, nameKey: "yesterday's dish", status: "drawn" as const, checkedOn: old },
    ]);

    await drawMissingSprites(ids.b, ["One more", "One too many"]);
    expect(drawDishSprite).toHaveBeenCalledTimes(1);
    expect(drawDishSprite).toHaveBeenCalledWith("One more");
  });
});

describe("the backfill", () => {
  it("draws the household's newest home-cooked dishes without a picture, a few at a time", async () => {
    const base = Date.now() - 60 * 60 * 1000;
    const add = (userId: string, kind: "cooked" | "out", name: string | null, minutes: number) =>
      db.insert(meals).values({ userId, kind, name, eatenOn: today, cuisine: "Unknown", createdOn: new Date(base + minutes * 60_000) });
    await add(ids.a, "cooked", "Old soup", 1);
    await add(ids.a, "cooked", "Toast", 2);
    await add(ids.b, "cooked", "Dal", 3);
    await add(ids.b, "out", "Pizza place", 4); // meals out aren't drawn
    await add(ids.a, "cooked", null, 5); // nor unnamed ones
    await add(ids.a, "cooked", "toast", 6); // same dish as Toast
    await add(ids.outsider, "cooked", "Outsider pie", 7); // another household
    await add(ids.a, "cooked", "Risotto", 8);
    const cat = await getOrCreateCat(ids.a);
    await db.insert(dishSprites).values({ catId: cat.id, nameKey: "risotto", status: "drawn", sprite: SPRITE });

    await drawMissingSprites(ids.a);

    expect(vi.mocked(drawDishSprite).mock.calls.map(([n]) => n)).toEqual(["toast", "Dal", "Old soup"].slice(0, BACKFILL_PER_VISIT));
  });

  it("does nothing, quietly, when every dish already has a drawing", async () => {
    await log(ids.a, "cooked", "Soup");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    await drawMissingSprites(ids.a);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect(drawDishSprite).toHaveBeenCalledTimes(1);
  });
});

describe("where sprites show", () => {
  it("fills in the meal log for the household, and not for other households", async () => {
    await log(ids.a, "cooked", "Gyoza");
    await log(ids.a, "out", "Gyoza bar");

    signInAs(ids.b);
    const { entries } = await getMealLog("household", 10);
    expect(entries.find((e) => e.name === "Gyoza")?.sprite).toEqual(SPRITE);
    expect(entries.find((e) => e.name === "Gyoza bar")?.sprite).toBeNull();

    // The outsider's own Gyoza has no drawing: the household's doesn't leak.
    await db.insert(meals).values({ userId: ids.outsider, kind: "cooked", name: "Gyoza", eatenOn: today, cuisine: "Unknown" });
    signInAs(ids.outsider);
    expect((await getMealLog("mine", 10)).entries[0].sprite).toBeNull();
  });

  it("gives the cat its last meal with the sprite", async () => {
    await log(ids.a, "cooked", "Omelette");
    await log(ids.b, "cooked", "omelette");
    const view = await getCatView(ids.a, today);
    expect(view.lastMeal).toMatchObject({ kind: "cooked", sprite: SPRITE });
  });
});
