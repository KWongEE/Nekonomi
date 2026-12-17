// Server-only helpers for phone scan handoffs (Issue #17). The code in the QR
// link is the only thing that lets a phone upload, so it is random enough
// that it can't be guessed (128 bits), and only its hash is stored.
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { scanHandoffs } from "@/db/schema";

/** A new code for the QR link: 16 random bytes as 22 URL-safe characters. */
export function newHandoffCode(): string {
  return randomBytes(16).toString("base64url");
}

export function hashHandoffCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

/** Looks like a code we issued. Saves a database lookup for junk URLs. */
export function isWellFormedCode(code: string): boolean {
  return /^[A-Za-z0-9_-]{22}$/.test(code);
}

/** The handoff for a code, if it exists and hasn't expired, in any status. */
export async function findLiveHandoff(code: string) {
  if (!isWellFormedCode(code)) return null;
  const [handoff] = await db
    .select()
    .from(scanHandoffs)
    .where(
      and(eq(scanHandoffs.codeHash, hashHandoffCode(code)), gt(scanHandoffs.expiresAt, new Date()))
    )
    .limit(1);
  return handoff ?? null;
}
