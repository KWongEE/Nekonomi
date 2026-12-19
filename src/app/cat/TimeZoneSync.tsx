"use client";

// The server renders the meal log, but "today" is the viewer's own calendar
// date. This keeps a cookie with the browser's time zone so the server knows
// it, and refreshes the page once if it was missing or has changed.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { TIME_ZONE_COOKIE } from "./periods";

export function TimeZoneSync({ serverTimeZone }: { serverTimeZone: string | undefined }) {
  const router = useRouter();
  useEffect(() => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timeZone || timeZone === serverTimeZone) return;
    // Zone names ("America/Los_Angeles") only use characters that are safe in
    // a cookie, so they're stored as they are, without URL encoding.
    document.cookie = `${TIME_ZONE_COOKIE}=${timeZone}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }, [router, serverTimeZone]);
  return null;
}
