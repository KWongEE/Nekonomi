// Server-only: checks one uploaded photo, enforces the household's daily
// limit, and asks Claude what's in it. Shared by the pantry page's scan
// button (Issue #16) and the phone handoff page (Issue #17), so both follow
// the same rules. Callers handle sign-in or handoff codes before calling this.
import { and, count, gt, inArray } from "drizzle-orm";
import { db } from "@/db";
import { photoScans } from "@/db/schema";
import { getHouseholdMemberIds } from "@/lib/household";
import { detectPantryItems } from "@/lib/pantry-vision";
import {
  DAILY_PHOTO_LIMIT,
  MAX_UPLOAD_BYTES,
  normalizeScannedItem,
  sniffImageType,
  type ScannedItem,
} from "@/app/pantry/scan";

export type ScanPhotoResult =
  | { ok: true; items: ScannedItem[]; photosLeftToday: number }
  | { ok: false; error: string; limitReached?: boolean; photosLeftToday?: number };

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// What the user sees for each way detectPantryItems can fail.
const SCAN_ERROR_MESSAGES = {
  unreadable: "Couldn't read this photo. Try a clearer, closer shot.",
  busy: "Photo scanning is busy right now. Wait a minute and try again.",
  unavailable: "Photo scanning isn't available right now. You can still add items by hand.",
} as const;

/**
 * Scan `photo` on behalf of `userId`: the photo is recorded against their
 * household's daily limit before Claude is called, so failed calls count too.
 */
export async function scanPhotoForUser(
  userId: string,
  photo: FormDataEntryValue | null
): Promise<ScanPhotoResult> {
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
  const memberIds = await getHouseholdMemberIds(userId);
  const since = new Date(Date.now() - ONE_DAY_MS);
  const [{ used }] = await db
    .select({ used: count() })
    .from(photoScans)
    .where(and(inArray(photoScans.userId, memberIds), gt(photoScans.createdOn, since)));
  if (used >= DAILY_PHOTO_LIMIT) {
    return {
      ok: false,
      error: `Your household has used all ${DAILY_PHOTO_LIMIT} photo scans for today. Try again tomorrow, or add items by hand.`,
      limitReached: true,
      photosLeftToday: 0,
    };
  }

  // Recorded before the API call, so failed calls count too.
  await db.insert(photoScans).values({ userId });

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
