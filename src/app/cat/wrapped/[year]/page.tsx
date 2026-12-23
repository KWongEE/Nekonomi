// Nekonomi Wrapped for one year (Issue #24): the signed-in user's own year in
// review, "so far" during the year. Worked out fresh on every visit.
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { getWrapped } from "@/lib/wrapped";
import { TIME_ZONE_COOKIE, todayInTimeZone } from "../../periods";
import { WrappedStories } from "../WrappedStories";

export async function generateMetadata({ params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  return { title: `${year} Wrapped — Nekonomi`, description: "Your year in meals." };
}

export default async function WrappedPage({ params }: { params: Promise<{ year: string }> }) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const { year: raw } = await params;
  const year = /^\d{4}$/.test(raw) ? Number(raw) : NaN;
  const today = todayInTimeZone((await cookies()).get(TIME_ZONE_COOKIE)?.value);
  const view = Number.isNaN(year) ? null : await getWrapped(userId, year, today);

  if (!view?.wrapped) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-950 px-6 text-slate-100">
        <div className="max-w-sm space-y-4 text-center">
          <p className="text-4xl">🐾</p>
          <h1 className="text-2xl font-bold">Nothing here</h1>
          <p className="text-slate-400">There&apos;s no Wrapped for {raw}: it&apos;s outside the years you&apos;ve logged meals in.</p>
          <Link href="/cat" className="inline-block rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-slate-900">
            Back to the Meal Log
          </Link>
        </div>
      </div>
    );
  }

  return <WrappedStories wrapped={view.wrapped} cat={view.cat} favoriteSprite={view.favoriteSprite} />;
}
