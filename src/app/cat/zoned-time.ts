// Turning a calendar date into a moment in time in the viewer's time zone
// (Issue #26): the Day view shows the cat as it was at midnight at the end of
// that day, wherever the viewer is. Pure, so daylight-saving days are tested.
import { addDays } from "./meals";

/** How far ahead of UTC `timeZone` is at `instant`, in milliseconds. */
function offsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wallClock = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return wallClock - (instant - (instant % 1000));
}

/**
 * The moment `isoDate` begins (00:00) in an IANA time zone such as
 * "America/Los_Angeles". Falls back to UTC when the zone is missing or unknown.
 */
export function startOfDayIn(isoDate: string, timeZone: string | undefined): Date {
  const midnightUtc = Date.parse(`${isoDate}T00:00:00Z`);
  if (!timeZone) return new Date(midnightUtc);
  try {
    const zone = decodeURIComponent(timeZone);
    // Guess with the offset at UTC midnight, then correct once with the offset
    // at the guess, which handles a daylight-saving change during the night.
    let instant = midnightUtc - offsetMs(midnightUtc, zone);
    instant = midnightUtc - offsetMs(instant, zone);
    return new Date(instant);
  } catch {
    return new Date(midnightUtc);
  }
}

/** Midnight at the end of `isoDate` in the time zone: the start of the next day. */
export function endOfDayIn(isoDate: string, timeZone: string | undefined): Date {
  return startOfDayIn(addDays(isoDate, 1), timeZone);
}
