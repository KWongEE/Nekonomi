import { describe, it, expect, beforeEach, afterAll, afterEach, vi } from "vitest";
import crypto from "node:crypto";
import { and, eq, inArray, like } from "drizzle-orm";
import { db } from "@/db";
import {
  groceryList,
  households,
  ingredients,
  meals,
  pantry,
  recipeIngredients,
  recipes,
  users,
} from "@/db/schema";
import { recordCook, type CookRowInput } from "./cook";

// Database tests for Cooking Mode's confirm step (Issue #19), against the real
// database with throwaway vitest-cook-* users and ingredients, deleted before
// and after.
const EMAILS = {
  a: "vitest-cook-a@nekonomi.local", // household 1
  b: "vitest-cook-b@nekonomi.local", // household 1
  outsider: "vitest-cook-outsider@nekonomi.local", // no household
};
const PREFIX = "vitest-cook-";

let ids: Record<keyof typeof EMAILS, string>;
let ing: Record<"flour" | "eggs" | "oil" | "rice", string>;

// The server checks the browser's date against its own UTC date.
const today = new Date().toISOString().slice(0, 10);

async function cleanup() {
  // Users cascade to their pantry, grocery list, recipes and meals; the
  // household goes with its creator. Ingredients are global, so they go by name.
  await db.delete(users).where(inArray(users.email, Object.values(EMAILS)));
  await db.delete(ingredients).where(like(ingredients.name, `${PREFIX}%`));
}

async function addRecipe(userId: string, rows: { ingredientId: string; quantity: string | null; unit: string | null }[]) {
  const [recipe] = await db.insert(recipes).values({ userId, name: "Vitest Pancakes" }).returning();
  const inserted = await db
    .insert(recipeIngredients)
    .values(rows.map((r) => ({ recipeId: recipe.id, ...r })))
    .returning();
  return { recipeId: recipe.id, rowIds: inserted.map((r) => r.id) };
}

async function pantryOf(userIds: string[]) {
  const rows = await db.select().from(pantry).where(inArray(pantry.userId, userIds));
  return Object.fromEntries(rows.map((r) => [r.ingredientId, { quantity: r.quantity, unit: r.unit, userId: r.userId }]));
}

function cook(userId: string, recipeId: string, rows: CookRowInput[], multiplier = 1) {
  return recordCook(userId, { recipeId, multiplier, eatenOn: today, today, rows });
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
    .values({ name: "Vitest Cook", createdBy: ids.a, inviteCode: crypto.randomBytes(4).toString("hex") })
    .returning();
  await db.update(users).set({ householdId: household.id }).where(inArray(users.id, [ids.a, ids.b]));

  const made = await db
    .insert(ingredients)
    .values(["flour", "eggs", "oil", "rice"].map((n) => ({ name: `${PREFIX}${n}` })))
    .returning();
  ing = Object.fromEntries(made.map((i) => [i.name.slice(PREFIX.length), i.id])) as typeof ing;
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(cleanup);

describe("taking amounts from the pantry", () => {
  it("converts units and updates the household's pantry row, not another household's", async () => {
    // Blair stocked the shared pantry; Alex cooks. The outsider has flour too.
    await db.insert(pantry).values([
      { userId: ids.b, ingredientId: ing.flour, quantity: "1", unit: "kg" },
      { userId: ids.b, ingredientId: ing.eggs, quantity: "12", unit: null },
      { userId: ids.outsider, ingredientId: ing.flour, quantity: "1", unit: "kg" },
    ]);
    const { recipeId, rowIds } = await addRecipe(ids.a, [
      { ingredientId: ing.flour, quantity: "125", unit: "g" },
      { ingredientId: ing.eggs, quantity: "2", unit: null },
    ]);

    const result = await cook(ids.a, recipeId, [
      { recipeIngredientId: rowIds[0], used: 250 }, // 2× the recipe
      { recipeIngredientId: rowIds[1], used: 4 },
    ], 2);

    expect(result).toMatchObject({ ok: true, summary: "Took 4 vitest-cook-eggs and 250 g vitest-cook-flour from the pantry." });
    expect(await pantryOf([ids.a, ids.b])).toEqual({
      [ing.flour]: { quantity: "0.75", unit: "kg", userId: ids.b },
      [ing.eggs]: { quantity: "8.00", unit: null, userId: ids.b },
    });
    expect((await pantryOf([ids.outsider]))[ing.flour]).toMatchObject({ quantity: "1.00" });
  });

  it("logs a cooked meal linked to the recipe, with the multiplier", async () => {
    const { recipeId, rowIds } = await addRecipe(ids.a, [{ ingredientId: ing.rice, quantity: "1", unit: "cup" }]);
    const result = await cook(ids.b, recipeId, [{ recipeIngredientId: rowIds[0], used: 0.5 }], 0.5);
    expect(result.ok).toBe(true);

    const rows = await db.select().from(meals).where(eq(meals.userId, ids.b));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: "cooked",
      name: "Vitest Pancakes",
      eatenOn: today,
      recipeId,
      multiplier: "0.50",
    });
  });

  it("removes what ran out and adds ticked items to the grocery list once", async () => {
    await db.insert(pantry).values([
      { userId: ids.a, ingredientId: ing.eggs, quantity: "2", unit: "eggs" },
      { userId: ids.a, ingredientId: ing.flour, quantity: "1", unit: "cup" },
    ]);
    // Flour is already pending on Blair's list, so it isn't added twice.
    await db.insert(groceryList).values({ userId: ids.b, ingredientId: ing.flour });
    const { recipeId, rowIds } = await addRecipe(ids.a, [
      { ingredientId: ing.eggs, quantity: "3", unit: "egg" },
      { ingredientId: ing.flour, quantity: "2", unit: "cups" },
    ]);

    const result = await cook(ids.a, recipeId, [
      { recipeIngredientId: rowIds[0], used: 3, addToGrocery: true },
      { recipeIngredientId: rowIds[1], used: 2, addToGrocery: true },
    ]);

    expect(result).toMatchObject({ ok: true, addedToGrocery: true });
    expect(await pantryOf([ids.a, ids.b])).toEqual({});
    const list = await db
      .select({ ingredientId: groceryList.ingredientId, quantity: groceryList.quantity })
      .from(groceryList)
      .where(inArray(groceryList.userId, [ids.a, ids.b]));
    expect(list).toHaveLength(2);
    expect(list).toContainEqual({ ingredientId: ing.eggs, quantity: null });
  });

  it("leaves ran-out items off the grocery list unless ticked", async () => {
    await db.insert(pantry).values({ userId: ids.a, ingredientId: ing.eggs, quantity: "2", unit: null });
    const { recipeId, rowIds } = await addRecipe(ids.a, [{ ingredientId: ing.eggs, quantity: "2", unit: null }]);
    const result = await cook(ids.a, recipeId, [{ recipeIngredientId: rowIds[0], used: 2 }]);
    expect(result).toMatchObject({ ok: true, addedToGrocery: false });
    expect(await db.select().from(groceryList).where(eq(groceryList.userId, ids.a))).toHaveLength(0);
  });
});

describe("rows the cook answers", () => {
  it("applies All gone, Some left and Unchanged", async () => {
    await db.insert(pantry).values([
      { userId: ids.a, ingredientId: ing.flour, quantity: "1", unit: "bag" },
      { userId: ids.a, ingredientId: ing.oil, quantity: "1", unit: "bottle" },
      { userId: ids.a, ingredientId: ing.rice, quantity: null, unit: null },
    ]);
    const { recipeId, rowIds } = await addRecipe(ids.a, [
      { ingredientId: ing.flour, quantity: "2", unit: "cup" },
      { ingredientId: ing.oil, quantity: null, unit: null },
      { ingredientId: ing.rice, quantity: "1", unit: "cup" },
    ]);

    const result = await cook(ids.a, recipeId, [
      { recipeIngredientId: rowIds[0], used: 2, choice: "some", left: "0.5" },
      { recipeIngredientId: rowIds[1], used: null }, // no amount: Unchanged by default
      { recipeIngredientId: rowIds[2], used: 1, choice: "gone" },
    ]);

    expect(result.ok).toBe(true);
    expect(await pantryOf([ids.a])).toEqual({
      [ing.flour]: { quantity: "0.50", unit: "bag", userId: ids.a },
      [ing.oil]: { quantity: "1.00", unit: "bottle", userId: ids.a },
    });
  });

  it("refuses, changing nothing, when a row needs an answer it didn't get", async () => {
    await db.insert(pantry).values([
      { userId: ids.a, ingredientId: ing.eggs, quantity: "6", unit: null },
      { userId: ids.a, ingredientId: ing.flour, quantity: "1", unit: "bag" },
    ]);
    const { recipeId, rowIds } = await addRecipe(ids.a, [
      { ingredientId: ing.eggs, quantity: "2", unit: null },
      { ingredientId: ing.flour, quantity: "2", unit: "cup" },
    ]);

    const result = await cook(ids.a, recipeId, [
      { recipeIngredientId: rowIds[0], used: 2 },
      { recipeIngredientId: rowIds[1], used: 2 },
    ]);

    expect(result).toEqual({ ok: false, error: expect.stringContaining("pantry changed") });
    expect((await pantryOf([ids.a]))[ing.eggs]).toMatchObject({ quantity: "6.00" });
    expect(await db.select().from(meals).where(eq(meals.userId, ids.a))).toHaveLength(0);
  });
});

describe("all or nothing", () => {
  it("leaves nothing changed when it fails part-way", async () => {
    await db.insert(pantry).values({ userId: ids.a, ingredientId: ing.eggs, quantity: "2", unit: null });
    const { recipeId, rowIds } = await addRecipe(ids.a, [{ ingredientId: ing.eggs, quantity: "2", unit: null }]);

    // Make the last step, logging the meal, fail after the pantry and
    // grocery-list writes have already run inside the transaction.
    const realTransaction = db.transaction.bind(db);
    vi.spyOn(db, "transaction").mockImplementation(((run: (tx: unknown) => Promise<unknown>) =>
      realTransaction(async (tx) => {
        const realInsert = tx.insert.bind(tx);
        tx.insert = ((table: unknown) => {
          if (table === meals) throw new Error("simulated failure");
          return realInsert(table as never);
        }) as typeof tx.insert;
        return run(tx);
      })) as typeof db.transaction);

    await expect(
      cook(ids.a, recipeId, [{ recipeIngredientId: rowIds[0], used: 2, addToGrocery: true }])
    ).rejects.toThrow("simulated failure");

    expect((await pantryOf([ids.a]))[ing.eggs]).toMatchObject({ quantity: "2.00" });
    expect(await db.select().from(groceryList).where(eq(groceryList.userId, ids.a))).toHaveLength(0);
    expect(await db.select().from(meals).where(eq(meals.userId, ids.a))).toHaveLength(0);
  });

  it("works from the pantry as it is at commit time when someone else is changing it", async () => {
    await db.insert(pantry).values({ userId: ids.a, ingredientId: ing.eggs, quantity: "3", unit: null });
    const { recipeId, rowIds } = await addRecipe(ids.a, [{ ingredientId: ing.eggs, quantity: "1", unit: null }]);

    // Blair is mid-way through changing the eggs to 10 and holds the row's lock.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let lockHeld!: () => void;
    const holding = new Promise<void>((resolve) => (lockHeld = resolve));
    const blair = db.transaction(async (tx) => {
      await tx.select().from(pantry).where(eq(pantry.userId, ids.a)).for("update");
      lockHeld();
      await gate;
      await tx.update(pantry).set({ quantity: "10" }).where(eq(pantry.userId, ids.a));
    });
    await holding;

    // Alex confirms meanwhile. Give it time to reach the pantry read, then let
    // Blair commit. Without the lock Alex would read 3 and write 2 over Blair's 10.
    const alex = cook(ids.a, recipeId, [{ recipeIngredientId: rowIds[0], used: 1 }]);
    await new Promise((resolve) => setTimeout(resolve, 2500));
    release();
    await blair;

    expect(await alex).toMatchObject({ ok: true });
    expect((await pantryOf([ids.a]))[ing.eggs]).toMatchObject({ quantity: "9.00" });
  });
});

describe("who can cook what", () => {
  it("won't mark another household's recipe as made", async () => {
    await db.insert(pantry).values({ userId: ids.outsider, ingredientId: ing.eggs, quantity: "6", unit: null });
    const { recipeId, rowIds } = await addRecipe(ids.outsider, [{ ingredientId: ing.eggs, quantity: "2", unit: null }]);

    const result = await cook(ids.a, recipeId, [{ recipeIngredientId: rowIds[0], used: 2 }]);

    expect(result).toEqual({ ok: false, error: "Recipe not found." });
    expect((await pantryOf([ids.outsider]))[ing.eggs]).toMatchObject({ quantity: "6.00" });
    expect(await db.select().from(meals).where(eq(meals.userId, ids.a))).toHaveLength(0);
  });

  it("rejects rows that don't match the recipe", async () => {
    const { recipeId, rowIds } = await addRecipe(ids.a, [{ ingredientId: ing.eggs, quantity: "2", unit: null }]);
    const other = await addRecipe(ids.a, [{ ingredientId: ing.flour, quantity: "1", unit: "cup" }]);

    expect(await cook(ids.a, recipeId, [])).toMatchObject({ ok: false });
    expect(await cook(ids.a, recipeId, [{ recipeIngredientId: other.rowIds[0], used: 1 }])).toMatchObject({ ok: false });
    expect(
      await cook(ids.a, recipeId, [
        { recipeIngredientId: rowIds[0], used: 1 },
        { recipeIngredientId: other.rowIds[0], used: 1 },
      ])
    ).toMatchObject({ ok: false });
  });

  it("rejects bad multipliers, amounts and dates", async () => {
    const { recipeId, rowIds } = await addRecipe(ids.a, [{ ingredientId: ing.eggs, quantity: "2", unit: null }]);
    const rows = [{ recipeIngredientId: rowIds[0], used: 2 }];

    expect(await cook(ids.a, recipeId, rows, 0.1)).toMatchObject({ ok: false });
    expect(await cook(ids.a, recipeId, rows, 11)).toMatchObject({ ok: false });
    expect(await cook(ids.a, recipeId, [{ recipeIngredientId: rowIds[0], used: -1 }])).toMatchObject({ ok: false });
    expect(
      await recordCook(ids.a, { recipeId, multiplier: 1, eatenOn: "2020-01-01", today, rows })
    ).toMatchObject({ ok: false });
    expect(await cook(ids.a, "not-a-uuid", rows)).toEqual({ ok: false, error: "Recipe not found." });
    expect(await db.select().from(meals).where(and(eq(meals.userId, ids.a)))).toHaveLength(0);
  });
});
