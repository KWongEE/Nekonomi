"use client";

// Desktop side of scanning with your phone (Issue #17): starts a handoff,
// checks it for new items every couple of seconds (less often while the tab
// is hidden),
// counts down to its expiry, and flags new items in the tab title when the
// user is looking at their phone instead.
import { useCallback, useEffect, useRef, useState } from "react";
import { endPhoneHandoff, getHandoffUpdate, startPhoneHandoff } from "./handoff-actions";
import { HANDOFF_HIDDEN_POLL_MS, HANDOFF_POLL_MS, type ScannedItem } from "./scan";

export type HandoffSession = {
  id: string;
  url: string;
  qrDataUrl: string;
  expiresAt: number;
};

// "open" while the phone can still send photos; "ended" if the server says the
// handoff was cancelled or replaced (e.g. a new QR code made in another tab).
export type HandoffState = "open" | "expired" | "ended";

export function usePhoneHandoff(onItems: (items: ScannedItem[]) => void) {
  const [session, setSession] = useState<HandoffSession | null>(null);
  const [state, setState] = useState<HandoffState>("open");
  const [photosReceived, setPhotosReceived] = useState(0);
  const [phoneDone, setPhoneDone] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // How many of the handoff's items have been added to the review screen.
  const seenCount = useRef(0);
  const onItemsRef = useRef(onItems);
  useEffect(() => {
    onItemsRef.current = onItems;
  }, [onItems]);

  // The expiry is worked out from the clock rather than waiting for the server.
  const expired = session !== null && now >= session.expiresAt;
  const currentState: HandoffState = state === "open" && !phoneDone && expired ? "expired" : state;
  const waiting = session !== null && currentState === "open" && !phoneDone;

  const start = useCallback(async () => {
    setStarting(true);
    setError(null);
    try {
      const result = await startPhoneHandoff();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      seenCount.current = 0;
      setSession({
        id: result.handoffId,
        url: result.url,
        qrDataUrl: result.qrDataUrl,
        expiresAt: result.expiresAt,
      });
      setState("open");
      setPhotosReceived(0);
      setPhoneDone(false);
      setNow(Date.now());
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setStarting(false);
    }
  }, []);

  /** Stop the handoff: "cancelled" when the user cancels, "collected" after saving. */
  const end = useCallback(
    (how: "cancelled" | "collected") => {
      if (session) endPhoneHandoff(session.id, how).catch(() => {});
      setSession(null);
      setError(null);
    },
    [session]
  );

  // Count down once a second while waiting for the phone.
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  // Check for new items every HANDOFF_POLL_MS, slowing to every
  // HANDOFF_HIDDEN_POLL_MS while the tab is hidden, and check straight away
  // when it becomes visible again.
  useEffect(() => {
    if (!waiting || !session) return;
    let stopped = false;
    let inFlight = false;
    let lastCheck = 0;

    async function check() {
      if (stopped || inFlight || !session) return;
      if (document.hidden && Date.now() - lastCheck < HANDOFF_HIDDEN_POLL_MS) return;
      inFlight = true;
      lastCheck = Date.now();
      try {
        const update = await getHandoffUpdate(session.id, seenCount.current);
        if (stopped || !update.ok) return;
        if (update.newItems.length > 0) onItemsRef.current(update.newItems);
        seenCount.current = update.totalItems;
        setPhotosReceived(update.photosReceived);
        if (update.phoneDone) setPhoneDone(true);
        if (update.state === "expired") setState("expired");
        else if (update.state !== "open") setState("ended");
      } catch {
        // A dropped request: the next check will try again.
      } finally {
        inFlight = false;
      }
    }

    const timer = setInterval(check, HANDOFF_POLL_MS);
    const onVisible = () => {
      if (!document.hidden) check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [waiting, session]);

  return {
    session,
    state: currentState,
    photosReceived,
    phoneDone,
    starting,
    error,
    msLeft: session ? session.expiresAt - now : 0,
    start,
    end,
  };
}

/**
 * While the tab is hidden, show how many new items are waiting in its title,
 * e.g. "(8) Items ready · Nekonomi". Returns a function to call with each
 * batch of new items; the title goes back to normal when the tab is visible.
 */
export function useNewItemsTitle() {
  const pending = useRef(0);
  const originalTitle = useRef<string | null>(null);

  useEffect(() => {
    function restore(force = false) {
      if ((document.hidden && !force) || originalTitle.current === null) return;
      document.title = originalTitle.current;
      originalTitle.current = null;
      pending.current = 0;
    }
    const onVisibilityChange = () => restore();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      restore(true);
    };
  }, []);

  return useCallback((newItemCount: number) => {
    if (!document.hidden || newItemCount === 0) return;
    originalTitle.current ??= document.title;
    pending.current += newItemCount;
    document.title = `(${pending.current}) Items ready · Nekonomi`;
  }, []);
}
