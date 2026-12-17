"use server";

// Phone side of scanning with your phone (Issue #17). These actions don't
// require sign-in: the handoff code from the QR link is what authorizes them,
// and photos count against the daily limit of the household that made it.
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { scanHandoffs } from "@/db/schema";
import { scanPhotoForUser } from "@/lib/photo-scan";
import { findLiveHandoff } from "@/lib/scan-handoff";
import { MAX_PHOTOS_PER_SCAN } from "@/app/pantry/scan";

// Why the phone can't send any more photos.
export type HandoffEnded = "expired" | "cancelled" | "collected" | "full";

export type PhonePhotoResult =
  | { ok: true; found: number }
  | { ok: false; error: string; ended?: HandoffEnded; limitReached?: boolean };

const ENDED_MESSAGES: Record<HandoffEnded, string> = {
  expired: "This link has expired. Make a new QR code on your computer.",
  cancelled: "This scan was cancelled on your computer.",
  collected: "This scan was already finished on your computer.",
  full: `That's ${MAX_PHOTOS_PER_SCAN} photos, the most for one scan. Tap Done.`,
};

export async function uploadPhonePhoto(code: string, formData: FormData): Promise<PhonePhotoResult> {
  const handoff = typeof code === "string" ? await findLiveHandoff(code) : null;
  if (!handoff) return { ok: false, error: ENDED_MESSAGES.expired, ended: "expired" };
  if (handoff.status !== "open") {
    return { ok: false, error: ENDED_MESSAGES[handoff.status], ended: handoff.status };
  }
  if (handoff.phoneDone) return { ok: false, error: ENDED_MESSAGES.collected, ended: "collected" };

  // Claim one of the handoff's photo slots in a single statement, so two
  // uploads at once can't both take the last one.
  const [claimed] = await db
    .update(scanHandoffs)
    .set({ photosReceived: sql`${scanHandoffs.photosReceived} + 1` })
    .where(
      and(
        eq(scanHandoffs.id, handoff.id),
        eq(scanHandoffs.status, "open"),
        eq(scanHandoffs.phoneDone, false),
        lt(scanHandoffs.photosReceived, MAX_PHOTOS_PER_SCAN),
        gt(scanHandoffs.expiresAt, new Date())
      )
    )
    .returning({ id: scanHandoffs.id });
  if (!claimed) return { ok: false, error: ENDED_MESSAGES.full, ended: "full" };

  const result = await scanPhotoForUser(handoff.userId, formData.get("photo"));
  if (!result.ok) return { ok: false, error: result.error, limitReached: result.limitReached };

  if (result.items.length > 0) {
    // Append to the list the desktop is reading. If the desktop ended the
    // handoff while Claude was reading the photo, nothing is added.
    await db
      .update(scanHandoffs)
      .set({ items: sql`${scanHandoffs.items} || ${JSON.stringify(result.items)}::jsonb` })
      .where(and(eq(scanHandoffs.id, handoff.id), eq(scanHandoffs.status, "open")));
  }
  return { ok: true, found: result.items.length };
}

/** The phone tapped "Done": the desktop stops waiting for more photos. */
export async function finishPhoneScan(code: string): Promise<void> {
  const handoff = typeof code === "string" ? await findLiveHandoff(code) : null;
  if (!handoff || handoff.status !== "open") return;
  await db.update(scanHandoffs).set({ phoneDone: true }).where(eq(scanHandoffs.id, handoff.id));
}
