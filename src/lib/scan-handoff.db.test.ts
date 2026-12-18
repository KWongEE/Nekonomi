import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";
import crypto from "node:crypto";
import { count, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { photoScans, scanHandoffs, users } from "@/db/schema";
import type { ScannedItem } from "@/app/pantry/scan";

// Integration tests for scanning with your phone (Issue #17). They run the
// real server actions against the real database, because the rules that keep
// the public phone page safe are SQL conditions. Sign-in, Claude and request
// headers are faked, so no API credits are spent.
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/pantry-vision", () => ({ detectPantryItems: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "http://test.local" }),
}));

const { auth } = await import("@/auth");
const { detectPantryItems } = await import("@/lib/pantry-vision");
const { startPhoneHandoff, getHandoffUpdate, endPhoneHandoff } = await import(
  "@/app/pantry/handoff-actions"
);
const { uploadPhonePhoto, finishPhoneScan } = await import("@/app/scan/[code]/actions");
const { hashHandoffCode } = await import("./scan-handoff");

const EMAIL_A = "vitest-handoff-a@nekonomi.local";
const EMAIL_B = "vitest-handoff-b@nekonomi.local";

const EGGS: ScannedItem = { name: "eggs", quantity: 12, unit: "egg", category: "dairy" };
const MILK: ScannedItem = { name: "milk", quantity: 1, unit: "gallon", category: "dairy" };

let userA: string;
let userB: string;

function signInAs(userId: string | null) {
  vi.mocked(auth).mockResolvedValue((userId ? { user: { id: userId } } : null) as never);
}

/** A tiny file that passes the JPEG magic-byte check. */
function photo(): FormData {
  const formData = new FormData();
  formData.append("photo", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], "p.jpg"));
  return formData;
}

/** Start a handoff as user A and return its id and the code from the QR link. */
async function startAsA() {
  signInAs(userA);
  const result = await startPhoneHandoff();
  if (!result.ok) throw new Error(result.error);
  return { id: result.handoffId, code: result.url.split("/scan/")[1], result };
}

async function handoffRow(id: string) {
  const [row] = await db.select().from(scanHandoffs).where(eq(scanHandoffs.id, id));
  return row;
}

async function cleanup() {
  // Deleting the users cascades to their handoffs and photo_scans rows.
  await db.delete(users).where(inArray(users.email, [EMAIL_A, EMAIL_B]));
}

beforeEach(async () => {
  await cleanup();
  vi.mocked(detectPantryItems).mockReset();
  vi.mocked(detectPantryItems).mockResolvedValue({ ok: true, items: [EGGS, MILK] });

  userA = crypto.randomUUID();
  userB = crypto.randomUUID();
  await db.insert(users).values([
    { id: userA, name: "Vitest Handoff A", email: EMAIL_A },
    { id: userB, name: "Vitest Handoff B", email: EMAIL_B },
  ]);
});

afterAll(cleanup);

describe("starting a handoff", () => {
  it("returns a link with a 22-character code and a QR image, and stores only the code's hash", async () => {
    const { id, code, result } = await startAsA();
    expect(result.ok && result.url).toMatch(/^http:\/\/test\.local\/scan\/[A-Za-z0-9_-]{22}$/);
    expect(result.ok && result.qrDataUrl).toMatch(/^data:image\/png;base64,/);

    const row = await handoffRow(id);
    expect(row.codeHash).toBe(hashHandoffCode(code));
    expect(JSON.stringify(row)).not.toContain(code);
    expect(row.expiresAt.getTime() - Date.now()).toBeGreaterThan(9 * 60 * 1000);
  });

  it("cancels the user's previous open handoff, so only one QR code works at a time", async () => {
    const first = await startAsA();
    await startAsA();
    expect((await handoffRow(first.id)).status).toBe("cancelled");
    const upload = await uploadPhonePhoto(first.code, photo());
    expect(upload).toMatchObject({ ok: false, ended: "cancelled" });
  });

  it("requires sign-in", async () => {
    signInAs(null);
    expect(await startPhoneHandoff()).toMatchObject({ ok: false });
  });
});

describe("phone uploads and desktop updates", () => {
  it("passes the phone's items to the desktop, only sending ones it hasn't seen", async () => {
    const { id, code } = await startAsA();
    expect(await uploadPhonePhoto(code, photo())).toEqual({ ok: true, found: 2 });

    const first = await getHandoffUpdate(id, 0);
    expect(first).toMatchObject({ ok: true, state: "open", photosReceived: 1, totalItems: 2 });
    expect(first.ok && first.newItems).toEqual([EGGS, MILK]);

    vi.mocked(detectPantryItems).mockResolvedValue({
      ok: true,
      items: [{ name: "rice", quantity: null, unit: null, category: "dry_goods" }],
    });
    await uploadPhonePhoto(code, photo());
    const second = await getHandoffUpdate(id, 2);
    expect(second.ok && second.newItems.map((item) => item.name)).toEqual(["rice"]);
    expect(second).toMatchObject({ photosReceived: 2, totalItems: 3 });
  });

  it("counts the phone's photos against the daily limit of the household that started it", async () => {
    const { code } = await startAsA();
    await uploadPhonePhoto(code, photo());
    const [{ n }] = await db.select({ n: count() }).from(photoScans).where(eq(photoScans.userId, userA));
    expect(n).toBe(1);
  });

  it("refuses photos once the household has hit its daily limit, without calling Claude", async () => {
    const { code } = await startAsA();
    await db.insert(photoScans).values(Array.from({ length: 30 }, () => ({ userId: userA })));
    expect(await uploadPhonePhoto(code, photo())).toMatchObject({ ok: false, limitReached: true });
    expect(detectPantryItems).not.toHaveBeenCalled();
  });

  it("refuses a 6th photo, without calling Claude", async () => {
    const { id, code } = await startAsA();
    await db.update(scanHandoffs).set({ photosReceived: 5 }).where(eq(scanHandoffs.id, id));
    expect(await uploadPhonePhoto(code, photo())).toMatchObject({ ok: false, ended: "full" });
    expect(detectPantryItems).not.toHaveBeenCalled();
  });

  it("gives the last photo slot to only one of two uploads sent at the same time", async () => {
    const { id, code } = await startAsA();
    await db.update(scanHandoffs).set({ photosReceived: 4 }).where(eq(scanHandoffs.id, id));
    const results = await Promise.all([uploadPhonePhoto(code, photo()), uploadPhonePhoto(code, photo())]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.ended === "full")).toHaveLength(1);
    expect((await handoffRow(id)).photosReceived).toBe(5);
  });

  it("stops taking photos once the phone taps Done", async () => {
    const { id, code } = await startAsA();
    await uploadPhonePhoto(code, photo());
    await finishPhoneScan(code);
    expect(await getHandoffUpdate(id, 2)).toMatchObject({ ok: true, phoneDone: true });
    expect(await uploadPhonePhoto(code, photo())).toMatchObject({ ok: false });
    expect(detectPantryItems).toHaveBeenCalledTimes(1);
  });
});

describe("codes that don't work", () => {
  it("rejects unknown and malformed codes, without calling Claude", async () => {
    for (const code of ["AAAAAAAAAAAAAAAAAAAAAA", "junk", "", "../../etc"]) {
      expect(await uploadPhonePhoto(code, photo())).toMatchObject({ ok: false, ended: "expired" });
    }
    expect(detectPantryItems).not.toHaveBeenCalled();
  });

  it("rejects an expired code, and the desktop sees it as expired", async () => {
    const { id, code } = await startAsA();
    await db
      .update(scanHandoffs)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(scanHandoffs.id, id));
    expect(await uploadPhonePhoto(code, photo())).toMatchObject({ ok: false, ended: "expired" });
    expect(await getHandoffUpdate(id, 0)).toMatchObject({ ok: true, state: "expired" });
    expect(detectPantryItems).not.toHaveBeenCalled();
  });

  it("blocks uploads after the desktop cancels, and clears the stored items", async () => {
    const { id, code } = await startAsA();
    await uploadPhonePhoto(code, photo());
    await endPhoneHandoff(id, "cancelled");

    const row = await handoffRow(id);
    expect(row.status).toBe("cancelled");
    expect(row.items).toEqual([]);
    expect(await uploadPhonePhoto(code, photo())).toMatchObject({ ok: false, ended: "cancelled" });
    expect(detectPantryItems).toHaveBeenCalledTimes(1);
  });

  it("blocks uploads after the desktop saves, and clears the stored items", async () => {
    const { id, code } = await startAsA();
    await uploadPhonePhoto(code, photo());
    await endPhoneHandoff(id, "collected");
    expect((await handoffRow(id)).items).toEqual([]);
    expect(await uploadPhonePhoto(code, photo())).toMatchObject({ ok: false, ended: "collected" });
  });
});

describe("another user", () => {
  it("can't read someone else's handoff", async () => {
    const { id, code } = await startAsA();
    await uploadPhonePhoto(code, photo());
    signInAs(userB);
    const update = await getHandoffUpdate(id, 0);
    expect(update).toMatchObject({ ok: true, state: "expired", totalItems: 0 });
    expect(update.ok && update.newItems).toEqual([]);
  });

  it("can't end someone else's handoff", async () => {
    const { id } = await startAsA();
    signInAs(userB);
    await endPhoneHandoff(id, "cancelled");
    expect((await handoffRow(id)).status).toBe("open");
  });

  it("gets nothing for a malformed handoff id", async () => {
    signInAs(userA);
    expect(await getHandoffUpdate("not-a-uuid", 0)).toMatchObject({ ok: true, state: "expired" });
    await expect(endPhoneHandoff("not-a-uuid", "cancelled")).resolves.toBeUndefined();
  });
});
