"use client";

import { useEffect, useRef, useState } from "react";
import { resizePhoto } from "@/app/pantry/resize-photo";
import { finishPhoneScan, uploadPhonePhoto } from "./actions";

type Shot = {
  id: number;
  thumbnailUrl: string | null;
  state: "sending" | "found" | "failed";
  message: string;
};

export function PhoneScanner({
  code,
  pantryLabel,
  photosAlreadySent,
  maxPhotos,
}: {
  code: string;
  pantryLabel: string;
  photosAlreadySent: number;
  maxPhotos: number;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const [shots, setShots] = useState<Shot[]>([]);
  const [sending, setSending] = useState(false);
  // Set once the handoff can't take more photos: expired, cancelled, etc.
  const [endedMessage, setEndedMessage] = useState<string | null>(null);
  const [full, setFull] = useState(photosAlreadySent >= maxPhotos);
  const [finished, setFinished] = useState(false);

  const photosSent = photosAlreadySent + shots.length;
  const canTakeMore = !sending && !full && !endedMessage && photosSent < maxPhotos;
  const anySent = photosSent > 0;

  // Ask before leaving mid-upload, so a stray swipe back doesn't lose a photo.
  useEffect(() => {
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending]);

  // Free the thumbnails' memory when the page goes away.
  const thumbnailUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = thumbnailUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function updateShot(id: number, patch: Partial<Shot>) {
    setShots((prev) => prev.map((shot) => (shot.id === id ? { ...shot, ...patch } : shot)));
  }

  async function handleFiles(fileList: FileList | null) {
    const files = Array.from(fileList ?? []).slice(0, maxPhotos - photosSent);
    if (cameraRef.current) cameraRef.current.value = "";
    if (galleryRef.current) galleryRef.current.value = "";
    if (files.length === 0) return;

    setSending(true);
    for (const file of files) {
      const id = nextId.current++;
      setShots((prev) => [...prev, { id, thumbnailUrl: null, state: "sending", message: "Sending…" }]);

      let blob: Blob;
      try {
        blob = await resizePhoto(file);
      } catch {
        updateShot(id, { state: "failed", message: "This phone couldn't open that image." });
        continue;
      }
      const thumbnailUrl = URL.createObjectURL(blob);
      thumbnailUrls.current.push(thumbnailUrl);
      updateShot(id, { thumbnailUrl, message: "Reading the photo…" });

      const formData = new FormData();
      formData.append("photo", blob, "photo.jpg");
      try {
        const result = await uploadPhonePhoto(code, formData);
        if (result.ok) {
          updateShot(id, {
            state: result.found > 0 ? "found" : "failed",
            message:
              result.found > 0
                ? `Found ${result.found} item${result.found === 1 ? "" : "s"}`
                : "No food found. Try again, closer up.",
          });
        } else {
          updateShot(id, { state: "failed", message: result.error });
          if (result.ended === "full") setFull(true);
          else if (result.ended) {
            setEndedMessage(result.error);
            break;
          }
          if (result.limitReached) break; // daily limit: later photos would fail too
        }
      } catch {
        updateShot(id, { state: "failed", message: "Couldn't reach Nekonomi. Check your connection." });
      }
    }
    setSending(false);
  }

  async function handleDone() {
    setSending(true);
    await finishPhoneScan(code).catch(() => {});
    setSending(false);
    setFinished(true);
  }

  if (finished) {
    return (
      <div className="space-y-2 text-center">
        <div className="text-4xl">✅</div>
        <h1 className="text-lg font-semibold text-slate-50">Photos sent</h1>
        <p className="text-sm text-slate-400">
          Finish adding them to your pantry on your computer. You can close this page.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-slate-50">Scan to your pantry</h1>
        <p className="text-sm text-slate-400">{`Adding to ${pantryLabel}`}</p>
      </div>

      {shots.length > 0 && (
        <ul className="space-y-2">
          {shots.map((shot) => (
            <li
              key={shot.id}
              className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900 p-2"
            >
              {shot.thumbnailUrl ? (
                // A local blob: URL of the resized photo, so next/image can't help here.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shot.thumbnailUrl} alt="" className="h-14 w-14 rounded-lg object-cover" />
              ) : (
                <div className="h-14 w-14 rounded-lg bg-slate-800" />
              )}
              <p
                className={`text-sm ${
                  shot.state === "found"
                    ? "text-emerald-400"
                    : shot.state === "failed"
                      ? "text-red-400"
                      : "text-slate-400"
                }`}
              >
                {shot.message}
              </p>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-slate-500" aria-live="polite">
        {`${photosSent} of ${maxPhotos} photos`}
      </p>

      {endedMessage && <p className="text-sm text-red-400">{endedMessage}</p>}
      {full && !endedMessage && (
        <p className="text-sm text-amber-300">
          {`That's ${maxPhotos} photos, the most for one scan. Tap Done.`}
        </p>
      )}

      {canTakeMore && (
        <div className="space-y-3">
          <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-4 text-base font-semibold text-slate-900 transition active:scale-95">
            {photosSent === 0 ? "📷 Take a photo" : "📷 Take another"}
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => handleFiles(e.target.files)}
            />
          </label>
          <label className="block cursor-pointer text-center text-sm text-slate-400 underline underline-offset-4">
            Choose from gallery
            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => handleFiles(e.target.files)}
            />
          </label>
        </div>
      )}

      {sending && <p className="text-center text-sm text-slate-400">Sending photo…</p>}

      {!endedMessage && anySent && !sending && (
        <button
          type="button"
          onClick={handleDone}
          className="w-full rounded-xl border border-slate-700 px-6 py-3 text-sm font-semibold text-slate-100 transition active:scale-95"
        >
          Done
        </button>
      )}
    </div>
  );
}
