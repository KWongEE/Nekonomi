// Pure helpers for the photo-scan feature (Issue #16). No DB, auth or API
// calls here, so this file is safe to import from client components and is
// unit-tested directly in scan.test.ts.
import type { IngredientCategory } from "@/db/schema";
import { CATEGORIES } from "./categories";

export const MAX_PHOTOS_PER_SCAN = 5;
// Photos (not scan sessions) per household per rolling 24 hours.
export const DAILY_PHOTO_LIMIT = 30;
// Server Actions reject request bodies over 1 MB by default; leave headroom
// for multipart overhead. The browser resizes photos well under this.
export const MAX_UPLOAD_BYTES = 950_000;
export const MAX_ITEMS_PER_SAVE = 100;

// Browser-side resize target: Claude downsizes anything bigger anyway, and
// ~1,568 px keeps labels readable at about half the token cost of 2,576 px.
export const RESIZE_LONG_EDGE_PX = 1568;

const NAME_MAX = 100;
const UNIT_MAX = 50;
// pantry.quantity is numeric(10, 2): 8 digits before the point, 2 after.
// Keep this in step with the column, or larger values fail to save.
const QUANTITY_MAX = 99_999_999.99;

const CATEGORY_VALUES = new Set<string>(CATEGORIES.map((c) => c.value));

export type ScannedItem = {
  name: string;
  quantity: number | null;
  unit: string | null;
  category: IngredientCategory;
};

export type SupportedImageType = "image/jpeg" | "image/png" | "image/webp";

/** Identify an image by its magic bytes rather than trusting the upload's declared type. */
export function sniffImageType(bytes: Uint8Array): SupportedImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

/**
 * Clean one item (from the model or from the review form). Returns null when
 * it can't be saved, e.g. an empty name.
 */
export function normalizeScannedItem(raw: {
  name?: unknown;
  quantity?: unknown;
  unit?: unknown;
  category?: unknown;
}): ScannedItem | null {
  const name =
    typeof raw.name === "string" ? raw.name.trim().replace(/\s+/g, " ").toLowerCase() : "";
  if (!name || name.length > NAME_MAX) return null;

  let quantity: number | null = null;
  const q =
    typeof raw.quantity === "string" && raw.quantity.trim() !== ""
      ? Number(raw.quantity)
      : raw.quantity;
  if (typeof q === "number" && Number.isFinite(q)) {
    const rounded = Math.round(q * 100) / 100;
    // Anything the column can't hold is a misread, not a real amount: treat it as unknown.
    if (rounded > 0 && rounded <= QUANTITY_MAX) quantity = rounded;
  }

  const unitStr = typeof raw.unit === "string" ? raw.unit.trim().toLowerCase() : "";
  const unit = unitStr ? unitStr.slice(0, UNIT_MAX) : null;

  const category =
    typeof raw.category === "string" && CATEGORY_VALUES.has(raw.category)
      ? (raw.category as IngredientCategory)
      : "other";

  return { name, quantity, unit, category };
}

/**
 * Combine the items found across several photos. The same name with the same
 * unit (or no unit) has its quantities added up; otherwise the first one wins.
 */
export function mergeScannedItems(lists: ScannedItem[][]): ScannedItem[] {
  const byName = new Map<string, ScannedItem>();
  for (const item of lists.flat()) {
    const existing = byName.get(item.name);
    if (!existing) {
      byName.set(item.name, { ...item });
      continue;
    }
    if (existing.unit === item.unit && existing.quantity !== null && item.quantity !== null) {
      const sum = Math.round((existing.quantity + item.quantity) * 100) / 100;
      existing.quantity = sum <= QUANTITY_MAX ? sum : null;
    }
  }
  return [...byName.values()];
}

// ─── Review screen rows ───────────────────────────────────
// One row on the review screen. Quantity is kept as the text in the input box
// so the user can type freely; the server re-checks it on save.
export type ReviewRow = {
  key: number;
  checked: boolean;
  alreadyHave: boolean;
  name: string;
  quantity: string;
  unit: string;
  category: IngredientCategory;
};

/**
 * Add newly found items to the review screen. A name that's already listed
 * gets its quantity added when the units match (as mergeScannedItems does),
 * and is otherwise left as the user has it. Items the household already owns
 * start unchecked, so saving doesn't overwrite them unless the user opts in.
 */
export function addItemsToReviewRows(
  rows: ReviewRow[],
  items: ScannedItem[],
  alreadyOwned: Set<string>
): ReviewRow[] {
  const result = rows.map((row) => ({ ...row }));
  let nextKey = rows.reduce((max, row) => Math.max(max, row.key), -1) + 1;

  for (const item of items) {
    const existing = result.find((row) => row.name === item.name);
    if (!existing) {
      result.push({
        key: nextKey++,
        checked: !alreadyOwned.has(item.name),
        alreadyHave: alreadyOwned.has(item.name),
        name: item.name,
        quantity: item.quantity === null ? "" : String(item.quantity),
        unit: item.unit ?? "",
        category: item.category,
      });
      continue;
    }
    const existingQuantity = Number(existing.quantity);
    if (
      existing.unit === (item.unit ?? "") &&
      existing.quantity !== "" &&
      Number.isFinite(existingQuantity) &&
      item.quantity !== null
    ) {
      const sum = Math.round((existingQuantity + item.quantity) * 100) / 100;
      if (sum <= QUANTITY_MAX) existing.quantity = String(sum);
    }
  }
  return result;
}

// ─── Phone handoff (Issue #17) ────────────────────────────
// How long a QR code works, and how often the desktop checks for results:
// every 2 seconds while the tab is visible, and every 10 while it's hidden
// (still often enough to flag new items in the tab title).
export const HANDOFF_LIFETIME_MS = 10 * 60 * 1000;
export const HANDOFF_POLL_MS = 2000;
export const HANDOFF_HIDDEN_POLL_MS = 10_000;

/** Time left as "m:ss", e.g. 522,000 ms → "8:42". Never negative. */
export function formatTimeLeft(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
