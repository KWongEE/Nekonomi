"use server";

// Desktop side of scanning with your phone (Issue #17): start a handoff and
// show its QR code, check it for new items, and end it. Every action here
// requires the signed-in user who started the handoff.
import { headers } from "next/headers";
import QRCode from "qrcode";
import { and, eq, lt } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { scanHandoffs } from "@/db/schema";
import { hashHandoffCode, newHandoffCode } from "@/lib/scan-handoff";
import { HANDOFF_LIFETIME_MS, type ScannedItem } from "./scan";

export type StartHandoffResult =
  | { ok: true; handoffId: string; url: string; qrDataUrl: string; expiresAt: number }
  | { ok: false; error: string };

export async function startPhoneHandoff(): Promise<StartHandoffResult> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, error: "Please sign in again." };

  // Tidy up: expired handoffs from anyone, and this user's earlier open one
  // (only one QR code per user works at a time).
  await db.delete(scanHandoffs).where(lt(scanHandoffs.expiresAt, new Date()));
  await db
    .update(scanHandoffs)
    .set({ status: "cancelled", items: [] })
    .where(and(eq(scanHandoffs.userId, userId), eq(scanHandoffs.status, "open")));

  const code = newHandoffCode();
  const expiresAt = new Date(Date.now() + HANDOFF_LIFETIME_MS);
  const [handoff] = await db
    .insert(scanHandoffs)
    .values({ codeHash: hashHandoffCode(code), userId, expiresAt })
    .returning({ id: scanHandoffs.id });

  // Build the link from the address the desktop is using (browsers send it as
  // the Origin header on every Server Action), so it works on production,
  // Vercel preview URLs and local dev alike.
  const requestHeaders = await headers();
  const origin =
    requestHeaders.get("origin") ??
    `${requestHeaders.get("x-forwarded-proto") ?? "https"}://${requestHeaders.get("host")}`;
  const url = `${origin}/scan/${code}`;

  // Dark on light with a quiet-zone margin: light-on-dark codes fail on some
  // phone cameras, even though the rest of the app is dark.
  const qrDataUrl = await QRCode.toDataURL(url, {
    margin: 2,
    width: 240,
    errorCorrectionLevel: "M",
    color: { dark: "#0f172a", light: "#ffffff" },
  });

  return { ok: true, handoffId: handoff.id, url, qrDataUrl, expiresAt: expiresAt.getTime() };
}

export type HandoffUpdate =
  | {
      ok: true;
      state: "open" | "expired" | "cancelled" | "collected";
      photosReceived: number;
      phoneDone: boolean;
      // Items found since `seenCount`; add them to the review screen.
      newItems: ScannedItem[];
      totalItems: number;
    }
  | { ok: false; error: string };

export async function getHandoffUpdate(
  handoffId: string,
  seenCount: number
): Promise<HandoffUpdate> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return { ok: false, error: "Please sign in again." };
  if (typeof handoffId !== "string" || !Number.isInteger(seenCount) || seenCount < 0) {
    return { ok: false, error: "Something went wrong. Make a new QR code." };
  }

  const [handoff] = await db
    .select()
    .from(scanHandoffs)
    .where(and(eq(scanHandoffs.id, handoffId), eq(scanHandoffs.userId, userId)))
    .limit(1)
    .catch(() => []); // a malformed id isn't a valid uuid
  if (!handoff) {
    return { ok: true, state: "expired", photosReceived: 0, phoneDone: false, newItems: [], totalItems: 0 };
  }

  const expired = handoff.expiresAt.getTime() <= Date.now();
  return {
    ok: true,
    state: handoff.status === "open" && expired ? "expired" : handoff.status,
    photosReceived: handoff.photosReceived,
    phoneDone: handoff.phoneDone,
    newItems: handoff.items.slice(seenCount),
    totalItems: handoff.items.length,
  };
}

/**
 * End a handoff: "cancelled" when the user cancels, "collected" once they've
 * saved. Either way the phone can't upload any more, and the stored items are
 * cleared. The row stays until it expires so the phone can say what happened.
 */
export async function endPhoneHandoff(
  handoffId: string,
  how: "cancelled" | "collected"
): Promise<void> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId || (how !== "cancelled" && how !== "collected")) return;

  await db
    .update(scanHandoffs)
    .set({ status: how, items: [] })
    .where(
      and(
        eq(scanHandoffs.id, handoffId),
        eq(scanHandoffs.userId, userId),
        eq(scanHandoffs.status, "open")
      )
    )
    .catch(() => {}); // a malformed id isn't a valid uuid: nothing to end
}
