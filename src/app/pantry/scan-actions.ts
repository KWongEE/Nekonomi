"use server";

// Server Actions for adding pantry items by photo (Issue #16). Errors are
// returned as values rather than thrown: Next.js hides thrown error messages
// in production builds, and these need to reach the user.
import { revalidatePath } from "next/cache";
import { and, count, gt, inArray } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { photoScans } from "@/db/schema";
import { getHouseholdMemberIds } from "@/lib/household";
import { upsertPantryItem } from "@/lib/pantry";
import { detectPantryItems } from "@/lib/pantry-vision";
import {
  DAILY_PHOTO_LIMIT,
  MAX_ITEMS_PER_SAVE,
  MAX_UPLOAD_BYTES,
  normalizeScannedItem,
  sniffImageType,
  type ScannedItem,
} from "./scan";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// What the user sees for each way detectPantryItems can fail.
const SCAN_ERROR_MESSAGES = {
  unreadable: "Couldn't read this photo. Try a clearer, closer shot.",
  busy: "Photo scanning is busy right now. Wait a minute and try again.",
  unavailable: "Photo scanning isn't available right now. You can still add items by hand below.",
} as const;

export type ScanPhotoResult =
  | { ok: true; items: ScannedItem[]; photosLeftToday: number }
  | { ok: false; error: string; limitReached?: boolean; photosLeftToday?: number };

// ─── Scan one photo ───────────────────────────────────────
// The client sends photos one at a time: each stays under the 1 MB Server
// Action body limit, and the user sees progress photo by photo.
export async function scanPantryPhoto(formData: FormData): Promise<ScanPhotoResult> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, error: "Please sign in again." };

  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    return { ok: false, error: "No photo was received." };
  }
  if (photo.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "That photo is too large. Try a different one." };
  }

  const bytes = new Uint8Array(await photo.arrayBuffer());
  const mediaType = sniffImageType(bytes);
  if (!mediaType) {
    return { ok: false, error: "That file isn't a JPEG, PNG or WebP image." };
  }

  // Per-household daily cap, counted in photos over a rolling 24 hours.
  const memberIds = await getHouseholdMemberIds(session.user.id);
  const since = new Date(Date.now() - ONE_DAY_MS);
  const [{ used }] = await db
    .select({ used: count() })
    .from(photoScans)
    .where(and(inArray(photoScans.userId, memberIds), gt(photoScans.createdOn, since)));
  if (used >= DAILY_PHOTO_LIMIT) {
    return {
      ok: false,
      error: `Your household has used all ${DAILY_PHOTO_LIMIT} photo scans for today. Try again tomorrow, or add items by hand below.`,
      limitReached: true,
      photosLeftToday: 0,
    };
  }

  // Recorded before the API call, so failed calls count too.
  await db.insert(photoScans).values({ userId: session.user.id });

  const result = await detectPantryItems(Buffer.from(bytes).toString("base64"), mediaType);
  // `used` was counted before this photo was recorded, so this photo is one more.
  const usedIncludingThisPhoto = used + 1;
  const photosLeftToday = DAILY_PHOTO_LIMIT - usedIncludingThisPhoto;

  if (!result.ok) {
    return { ok: false, error: SCAN_ERROR_MESSAGES[result.reason], photosLeftToday };
  }

  const items = result.items
    .map((item) => normalizeScannedItem(item))
    .filter((item): item is ScannedItem => item !== null);

  return { ok: true, items, photosLeftToday };
}

// ─── Save the items the user confirmed ────────────────────
export type SaveScannedResult =
  | { ok: true; added: number; updated: number }
  | { ok: false; error: string };

export async function saveScannedItems(rawItems: unknown): Promise<SaveScannedResult> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, error: "Please sign in again." };

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, error: "No items selected." };
  }
  if (rawItems.length > MAX_ITEMS_PER_SAVE) {
    return { ok: false, error: `Select at most ${MAX_ITEMS_PER_SAVE} items at a time.` };
  }

  const items = rawItems
    .map((raw) => (raw && typeof raw === "object" ? normalizeScannedItem(raw) : null))
    .filter((item): item is ScannedItem => item !== null);
  if (items.length === 0) return { ok: false, error: "Every selected item needs a name." };

  const memberIds = await getHouseholdMemberIds(session.user.id);
  let added = 0;
  let updated = 0;
  for (const item of items) {
    const outcome = await upsertPantryItem({
      userId: session.user.id,
      memberIds,
      name: item.name,
      category: item.category,
      quantity: item.quantity === null ? null : String(item.quantity),
      unit: item.unit,
      // The review screen leaves items the household already has unchecked;
      // checking one means "update it with these values".
      updateExisting: true,
    });
    if (outcome === "added") added++;
    if (outcome === "updated") updated++;
  }

  revalidatePath("/pantry");
  return { ok: true, added, updated };
}
