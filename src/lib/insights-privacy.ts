// Keeps phone handoff codes out of Vercel Analytics and Speed Insights. The
// phone scan page's address contains its code (/scan/<code>), which works
// like a password for 10 minutes, so it must never be sent to a third party.
const HANDOFF_PAGE = /^\/scan\/[^/]+/;

function isHandoffPage(url: URL): boolean {
  return HANDOFF_PAGE.test(url.pathname);
}

/** For Analytics: drop visits to the phone page entirely. */
export function skipHandoffPages<T extends { url: string }>(event: T): T | null {
  return isHandoffPage(new URL(event.url)) ? null : event;
}

/**
 * For Speed Insights: keep the phone page's measurements (it's the page most
 * used on mobile data), with the code replaced by "[code]".
 */
export function hideHandoffCode<T extends { url: string }>(event: T): T {
  const url = new URL(event.url);
  if (!isHandoffPage(url)) return event;
  url.pathname = url.pathname.replace(HANDOFF_PAGE, "/scan/[code]");
  url.search = "";
  url.hash = "";
  return { ...event, url: url.toString() };
}
