"use client";

// Vercel Web Analytics (page views) and Speed Insights (real users' page
// speed). Neither sends anything in development. A client component, because
// beforeSend is a function and functions can't be passed from the
// server-rendered root layout.
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { hideHandoffCode, skipHandoffPages } from "@/lib/insights-privacy";

export function VercelInsights() {
  return (
    <>
      <Analytics beforeSend={skipHandoffPages} />
      <SpeedInsights beforeSend={hideHandoffCode} />
    </>
  );
}
