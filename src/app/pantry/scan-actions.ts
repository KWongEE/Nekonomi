"use server";

// Server Actions for adding pantry items by photo (Issue #16). Errors are
// returned as values rather than thrown: Next.js hides thrown error messages
// in production builds, and these need to reach the user.
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { getHouseholdMemberIds } from "@/lib/household";
import { upsertPantryItem } from "@/lib/pantry";
import { scanPhotoForUser, type ScanPhotoResult } from "@/lib/photo-scan";
import { MAX_ITEMS_PER_SAVE, normalizeScannedItem, type ScannedItem } from "./scan";

export type { ScanPhotoResult };

// ─── Scan one photo ───────────────────────────────────────
// The client sends photos one at a time: each stays under the 1 MB Server
// Action body limit, and the user sees progress photo by photo.
export async function scanPantryPhoto(formData: FormData): Promise<ScanPhotoResult> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, error: "Please sign in again." };
  return scanPhotoForUser(session.user.id, formData.get("photo"));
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
