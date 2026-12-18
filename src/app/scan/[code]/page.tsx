// The page a phone opens from the QR code (Issue #17). No sign-in: the code
// in the URL is checked against an open, unexpired handoff instead.
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { households, users } from "@/db/schema";
import { findLiveHandoff } from "@/lib/scan-handoff";
import { MAX_PHOTOS_PER_SCAN } from "@/app/pantry/scan";
import { PhoneScanner } from "./PhoneScanner";

export const metadata: Metadata = {
  title: "Scan to your pantry — Nekonomi",
  // The code in this URL works like a password for 10 minutes: keep it out
  // of search engines and out of the Referer header sent to other sites.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function pantryLabel(userId: string): Promise<string> {
  const [row] = await db
    .select({ householdName: households.name })
    .from(users)
    .leftJoin(households, eq(users.householdId, households.id))
    .where(eq(users.id, userId))
    .limit(1);
  return row?.householdName ? `${row.householdName}'s pantry` : "your pantry";
}

function Message({ emoji, title, body }: { emoji: string; title: string; body: string }) {
  return (
    <div className="space-y-2 text-center">
      <div className="text-4xl">{emoji}</div>
      <h1 className="text-lg font-semibold text-slate-50">{title}</h1>
      <p className="text-sm text-slate-400">{body}</p>
    </div>
  );
}

export default async function PhoneScanPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const handoff = await findLiveHandoff(code);

  let content: React.ReactNode;
  if (!handoff) {
    content = (
      <Message emoji="⏱️" title="This link has expired" body="Make a new QR code on your computer." />
    );
  } else if (handoff.status === "cancelled") {
    content = (
      <Message emoji="✋" title="Scan cancelled" body="This scan was cancelled on your computer." />
    );
  } else if (handoff.status === "collected" || handoff.phoneDone) {
    content = (
      <Message emoji="✅" title="Photos sent" body="Finish adding them to your pantry on your computer." />
    );
  } else {
    content = (
      <PhoneScanner
        code={code}
        pantryLabel={await pantryLabel(handoff.userId)}
        photosAlreadySent={handoff.photosReceived}
        maxPhotos={MAX_PHOTOS_PER_SCAN}
      />
    );
  }

  return (
    <main className="flex min-h-screen flex-col bg-slate-950 px-5 py-8 text-slate-100">
      <div className="mx-auto w-full max-w-sm space-y-6">
        <p className="text-xs font-medium text-slate-500">🍱 Nekonomi</p>
        {content}
      </div>
    </main>
  );
}
