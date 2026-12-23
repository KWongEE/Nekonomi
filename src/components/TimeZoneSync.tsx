"use client";

// Pages are rendered on the server, but "today" and "this week" are the
// viewer's own calendar (the meal log, Issue #22; Tasties, Issue #20). This
// keeps a cookie with the browser's time zone so the server knows it, and
// refreshes the page once if it was missing or has changed. It reads the
// cookie in the browser, so the root layout stays free of cookies().
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { TIME_ZONE_COOKIE } from "@/app/cat/periods";

function currentCookie(): string | undefined {
  return document.cookie
    .split("; ")
    .find((part) => part.startsWith(`${TIME_ZONE_COOKIE}=`))
    ?.slice(TIME_ZONE_COOKIE.length + 1);
}

export function TimeZoneSync() {
  const router = useRouter();
  useEffect(() => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timeZone || timeZone === currentCookie()) return;
    // Zone names ("America/Los_Angeles") only use characters that are safe in
    // a cookie, so they're stored as they are, without URL encoding.
    document.cookie = `${TIME_ZONE_COOKIE}=${timeZone}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }, [router]);
  return null;
}
