import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  integer,
  primaryKey,
  numeric,
  pgEnum,
  jsonb,
  boolean,
  index,
  date,
  check,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ─── Enums ────────────────────────────────────────────────
export const ingredientCategoryEnum = pgEnum("ingredient_category", [
  "produce",
  "dairy",
  "meat_seafood",
  "bakery",
  "frozen",
  "dry_goods",
  "beverages",
  "condiments",
  "snacks",
  "other",
]);

export type IngredientCategory = (typeof ingredientCategoryEnum.enumValues)[number];
import type { AdapterAccountType } from "next-auth/adapters";
import type { ScannedItem } from "@/app/pantry/scan";
import type { Cuisine } from "@/app/cat/cuisines";
import type { CatCoat } from "@/app/cat/coats";
import type { DishSprite } from "@/app/cat/sprites";

// ─── Users ────────────────────────────────────────────────
export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  // Nullable: a user isn't required to be in a household. Visibility for
  // pantry/recipes/grocery_list is derived live from this column at query
  // time — those tables are not themselves household-scoped.
  householdId: uuid("household_id").references((): AnyPgColumn => households.id, {
    onDelete: "set null",
  }),
  createdOn: timestamp("created_on", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ─── Households ───────────────────────────────────────────
export const households = pgTable("households", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  createdBy: text("created_by")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  inviteCode: varchar("invite_code", { length: 12 }).notNull().unique(),
  createdOn: timestamp("created_on", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ─── NextAuth Adapter Tables ──────────────────────────────
export const accounts = pgTable(
  "accounts",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [
    primaryKey({ columns: [account.provider, account.providerAccountId] }),
  ]
);

export const sessions = pgTable("sessions", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (vt) => [primaryKey({ columns: [vt.identifier, vt.token] })]
);

// ─── Ingredients ──────────────────────────────────────────
export const ingredients = pgTable("ingredients", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull().unique(),
  category: ingredientCategoryEnum("category").default("other").notNull(),
});

// ─── Pantry ───────────────────────────────────────────────
export const pantry = pgTable("pantry", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  ingredientId: uuid("ingredient_id")
    .notNull()
    .references(() => ingredients.id, { onDelete: "cascade" }),
  quantity: numeric("quantity", { precision: 10, scale: 2 }),
  unit: varchar("unit", { length: 50 }),
  updatedOn: timestamp("updated_on", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ─── PhotoScans ───────────────────────────────────────────
// One row per photo sent to the Claude API for pantry scanning (Issue #16).
// Only used to enforce the per-household daily scan cap — no image data or
// results are stored here.
export const photoScans = pgTable("photo_scans", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdOn: timestamp("created_on", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ─── Meals (Issue #18) ────────────────────────────────────
// Every meal someone logs: cooked at home or eaten out. Cooking Mode (Issue
// #19), Tasties (Issue #20) and the cat (Issue #21) all build on this log.
export type MealKind = "cooked" | "out";

export const meals = pgTable(
  "meals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 20 }).$type<MealKind>().notNull(),
    // Optional; shown as "Home-cooked meal" or "Meal out" when empty.
    name: varchar("name", { length: 100 }),
    // The user's own calendar date (from their browser), not a UTC timestamp,
    // so a late dinner isn't logged as tomorrow.
    eatenOn: date("eaten_on", { mode: "string" }).notNull(),
    createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
    // Issue #23. Empty until worked out; Claude fills it in after the meal is
    // logged, and unnamed meals are "Unknown" straight away.
    cuisine: varchar("cuisine", { length: 20 }).$type<Cuisine>(),
    // True once the person who logged the meal picks a cuisine themselves;
    // Claude never overwrites it after that.
    cuisineByUser: boolean("cuisine_by_user").notNull().default(false),
    // When Claude was asked. Set before the call, so a failed call isn't
    // retried, and counted toward the household's daily limit.
    cuisineCheckedOn: timestamp("cuisine_checked_on", { withTimezone: true }),
    // Issue #19: the recipe a meal was cooked from (Cooking Mode or "I made
    // this"), and how much of it. Empty for meals logged by hand; the link is
    // cleared if the recipe is deleted, but the meal keeps its name.
    recipeId: uuid("recipe_id").references((): AnyPgColumn => recipes.id, { onDelete: "set null" }),
    multiplier: numeric("multiplier", { precision: 4, scale: 2 }),
  },
  (t) => [index("meals_user_eaten_on_idx").on(t.userId, t.eatenOn)]
);

// ─── Cats (Issue #21) ─────────────────────────────────────
// The Nekonomi cat: one per household, or per user for someone without one.
// Only its name and coat are stored; hunger and shape are worked out live from
// meals. A solo user's cat stays here while they're in a household, and is
// theirs again if they leave.

export const cats = pgTable(
  "cats",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    householdId: uuid("household_id")
      .unique()
      .references(() => households.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 20 }).notNull().default("Neko"),
    coat: varchar("coat", { length: 20 }).$type<CatCoat>().notNull().default("orange"),
    createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
  },
  // Exactly one owner: a household or a user.
  (t) => [check("cats_one_owner", sql`(${t.householdId} is null) <> (${t.userId} is null)`)]
);

// ─── Dish sprites (Issue #25) ─────────────────────────────
// Claude's 16×16 drawing of each dish a cat has been fed, keyed by the dish
// name with case and spacing ignored, so every later meal of that name reuses
// it. A row is claimed before Claude is asked (status "pending", checked_on
// set), so each name is sent at most once; a failed drawing isn't retried.
export const dishSprites = pgTable(
  "dish_sprites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    catId: uuid("cat_id")
      .notNull()
      .references(() => cats.id, { onDelete: "cascade" }),
    nameKey: varchar("name_key", { length: 255 }).notNull(),
    status: varchar("status", { length: 20 }).$type<"pending" | "drawn" | "failed">().notNull().default("pending"),
    sprite: jsonb("sprite").$type<DishSprite>(),
    // When Claude was asked; counts toward the household's daily limit.
    checkedOn: timestamp("checked_on", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("dish_sprites_cat_name_idx").on(t.catId, t.nameKey)]
);

// ─── Tastie allowances (Issue #20) ────────────────────────
// How many meals out a person is happy to have each week. One row per change,
// keyed by the Monday of the week it takes effect from, so past weeks keep the
// allowance they had. No row before a week means the default (4).
export const tastieAllowances = pgTable(
  "tastie_allowances",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    weekStart: date("week_start", { mode: "string" }).notNull(),
    allowance: integer("allowance").notNull(),
    updatedOn: timestamp("updated_on", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.weekStart] })]
);

// ─── Phone scan handoffs (Issue #17) ──────────────────────
// A short-lived link between a desktop and a phone: the desktop shows a QR
// code with a random code, the phone uploads photos with it, and the detected
// items wait here until the desktop picks them up. Photos are never stored.
export const scanHandoffs = pgTable(
  "scan_handoffs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // SHA-256 of the code in the QR link, so a database leak can't be used to
    // upload to someone's pantry. The code itself is only ever in the link.
    codeHash: text("code_hash").notNull().unique(),
    // The desktop user who started it; their household's daily limit applies.
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // open → cancelled (desktop cancelled) or collected (desktop saved).
    status: varchar("status", { length: 20 }).$type<"open" | "cancelled" | "collected">().notNull().default("open"),
    // Every item found so far, in arrival order. The desktop asks for the ones
    // after the last index it has seen.
    items: jsonb("items").$type<ScannedItem[]>().notNull().default([]),
    photosReceived: integer("photos_received").notNull().default(0),
    // The phone tapped "Done".
    phoneDone: boolean("phone_done").notNull().default(false),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdOn: timestamp("created_on", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("scan_handoffs_expires_at_idx").on(t.expiresAt)]
);

// ─── Recipes ──────────────────────────────────────────────
export const recipes = pgTable("recipes", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  instructions: text("instructions"),
  cookTimeMinutes: integer("cook_time_minutes"),
  createdOn: timestamp("created_on", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ─── RecipeIngredients (M2M) ──────────────────────────────
export const recipeIngredients = pgTable("recipe_ingredients", {
  id: uuid("id").defaultRandom().primaryKey(),
  recipeId: uuid("recipe_id")
    .notNull()
    .references(() => recipes.id, { onDelete: "cascade" }),
  ingredientId: uuid("ingredient_id")
    .notNull()
    .references(() => ingredients.id, { onDelete: "cascade" }),
  quantity: numeric("quantity", { precision: 10, scale: 2 }),
  unit: varchar("unit", { length: 50 }),
  optional: integer("optional").default(0).notNull(), // 0=required, 1=optional
});

// ─── Tags ─────────────────────────────────────────────────
export const tags = pgTable("tags", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
});

// ─── RecipeTags (M2M) ─────────────────────────────────────
export const recipeTags = pgTable(
  "recipe_tags",
  {
    recipeId: uuid("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.recipeId, t.tagId] })]
);

// ─── GroceryList ──────────────────────────────────────────
export const groceryStatusEnum = pgEnum("grocery_status", ["pending", "purchased"]);

export const groceryList = pgTable("grocery_list", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  ingredientId: uuid("ingredient_id")
    .notNull()
    .references(() => ingredients.id, { onDelete: "cascade" }),
  quantity: numeric("quantity", { precision: 10, scale: 2 }),
  unit: varchar("unit", { length: 50 }),
  status: groceryStatusEnum("status").default("pending").notNull(),
  updatedOn: timestamp("updated_on", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ─── Stores ───────────────────────────────────────────────
export const stores = pgTable("stores", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
});

// ─── IngredientStores (M2M) ───────────────────────────────
export const ingredientStores = pgTable(
  "ingredient_stores",
  {
    ingredientId: uuid("ingredient_id")
      .notNull()
      .references(() => ingredients.id, { onDelete: "cascade" }),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.ingredientId, t.storeId] })]
);
