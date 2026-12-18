"use client";

// Vercel Web Analytics: page views on the deployed site (nothing is sent in
// development). A client component, because beforeSend is a function and
// functions can't be passed from the server-rendered root layout.
import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

// The phone scan page's address contains its handoff code (/scan/<code>),
// which works like a password for 10 minutes, so those page views are never
// sent.
function skipHandoffPages(event: BeforeSendEvent): BeforeSendEvent | null {
  return new URL(event.url).pathname.startsWith("/scan/") ? null : event;
}

export function VercelAnalytics() {
  return <Analytics beforeSend={skipHandoffPages} />;
}
