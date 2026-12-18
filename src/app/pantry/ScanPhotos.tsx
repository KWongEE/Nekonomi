"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { IngredientCategory } from "@/db/schema";
import { CATEGORIES } from "./categories";
import { resizePhoto } from "./resize-photo";
import {
  MAX_PHOTOS_PER_SCAN,
  addItemsToReviewRows,
  formatTimeLeft,
  mergeScannedItems,
  type ReviewRow,
  type ScannedItem,
} from "./scan";
import { saveScannedItems, scanPantryPhoto } from "./scan-actions";
import { useNewItemsTitle, usePhoneHandoff } from "./usePhoneHandoff";

type Phase =
  | { kind: "idle" }
  | { kind: "scanning"; current: number; total: number }
  | { kind: "review" }
  | { kind: "saving" };

export function ScanPhotos({ existingNames }: { existingNames: string[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [photosLeftToday, setPhotosLeftToday] = useState<number | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const alreadyOwned = useMemo(() => new Set(existingNames), [existingNames]);
  const flagNewItemsInTitle = useNewItemsTitle();

  // Items from the phone go straight onto the review screen as they arrive.
  const addPhoneItems = useCallback(
    (items: ScannedItem[]) => {
      setRows((prev) => addItemsToReviewRows(prev, items, alreadyOwned));
      setPhase((prev) => (prev.kind === "idle" ? { kind: "review" } : prev));
      setNotice(null);
      flagNewItemsInTitle(items.length);
    },
    [alreadyOwned, flagNewItemsInTitle]
  );
  const phone = usePhoneHandoff(addPhoneItems);

  async function handleFiles(fileList: FileList | null) {
    const files = Array.from(fileList ?? []);
    if (inputRef.current) inputRef.current.value = "";
    if (files.length === 0) return;

    setNotice(null);
    const problemsFound: string[] = [];
    if (files.length > MAX_PHOTOS_PER_SCAN) {
      problemsFound.push(`Only the first ${MAX_PHOTOS_PER_SCAN} photos were scanned.`);
    }
    const batch = files.slice(0, MAX_PHOTOS_PER_SCAN);

    const results: ScannedItem[][] = [];
    for (const [i, file] of batch.entries()) {
      setPhase({ kind: "scanning", current: i + 1, total: batch.length });
      const label = batch.length > 1 ? `Photo ${i + 1}: ` : "";

      let blob: Blob;
      try {
        blob = await resizePhoto(file);
      } catch {
        problemsFound.push(`${label}This browser couldn't open that image. Try a JPEG or PNG.`);
        continue;
      }

      const formData = new FormData();
      formData.append("photo", blob, "photo.jpg");
      try {
        const result = await scanPantryPhoto(formData);
        if (result.photosLeftToday !== undefined) setPhotosLeftToday(result.photosLeftToday);
        if (result.ok) {
          results.push(result.items);
          if (result.items.length === 0) problemsFound.push(`${label}No food found in this photo.`);
        } else {
          problemsFound.push(`${label}${result.error}`);
          if (result.limitReached) break; // daily cap: later photos would fail too
        }
      } catch {
        problemsFound.push(`${label}Couldn't reach the server. Check your connection and try again.`);
      }
    }

    const newRows = addItemsToReviewRows([], mergeScannedItems(results), alreadyOwned);
    setRows(newRows);
    setProblems(problemsFound);
    setPhase(newRows.length > 0 ? { kind: "review" } : { kind: "idle" });
  }

  function updateRow(key: number, patch: Partial<ReviewRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function reset() {
    setRows([]);
    setProblems([]);
    setPhase({ kind: "idle" });
  }

  function cancel() {
    if (phone.session) phone.end("cancelled");
    reset();
  }

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // Clipboard blocked (e.g. not HTTPS): the link is still shown to copy by hand.
    }
  }

  async function handleSave() {
    const selected = rows.filter((r) => r.checked);
    if (selected.length === 0) return;
    setPhase({ kind: "saving" });
    try {
      const result = await saveScannedItems(
        selected.map((r) => ({
          name: r.name,
          quantity: r.quantity,
          unit: r.unit,
          category: r.category,
        }))
      );
      if (!result.ok) {
        setProblems([result.error]);
        setPhase({ kind: "review" });
        return;
      }
      if (phone.session) phone.end("collected");
      const parts = [];
      if (result.added) parts.push(`added ${result.added}`);
      if (result.updated) parts.push(`updated ${result.updated}`);
      reset();
      setNotice(`Done: ${parts.join(", ") || "nothing changed"}.`);
      router.refresh();
    } catch {
      setProblems(["Couldn't reach the server. Check your connection and try again."]);
      setPhase({ kind: "review" });
    }
  }

  const checkedCount = rows.filter((r) => r.checked).length;
  const inputClass =
    "rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none ring-amber-400 transition focus:border-amber-400 focus:ring-1 disabled:opacity-50";
  const showStart = (phase.kind === "idle" || phase.kind === "scanning") && !phone.session;

  return (
    <div className="space-y-4">
      {showStart && (
        <>
          <p className="text-sm text-slate-400">
            {`Take or upload up to ${MAX_PHOTOS_PER_SCAN} photos of your shelves, fridge or a grocery receipt. You'll check the list before anything is saved.`}
          </p>
          {photosLeftToday !== null && (
            <p className="text-xs text-slate-500">
              {`Your household has ${photosLeftToday} photo scan${photosLeftToday === 1 ? "" : "s"} left today.`}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <label
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-amber-300 active:scale-95 ${
                phase.kind === "scanning" ? "pointer-events-none opacity-50" : ""
              }`}
            >
              {phase.kind === "scanning"
                ? `Scanning photo ${phase.current} of ${phase.total}…`
                : "📷 Scan photos"}
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                disabled={phase.kind === "scanning"}
                onChange={(e) => handleFiles(e.target.files)}
              />
            </label>
            {/* Only on computers: a phone can't scan its own QR code. */}
            <button
              type="button"
              onClick={phone.start}
              disabled={phase.kind === "scanning" || phone.starting}
              className="rounded-xl border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-amber-400 hover:text-amber-300 disabled:opacity-50 pointer-coarse:hidden"
            >
              {phone.starting ? "Making a QR code…" : "📱 Use your phone"}
            </button>
          </div>
          {phone.error && <p className="text-sm text-red-400">{phone.error}</p>}
        </>
      )}

      {phone.session && (
        <PhoneHandoffPanel
          qrDataUrl={phone.session.qrDataUrl}
          url={phone.session.url}
          state={phone.state}
          photosReceived={phone.photosReceived}
          phoneDone={phone.phoneDone}
          msLeft={phone.msLeft}
          linkCopied={linkCopied}
          hasItems={rows.length > 0}
          onCopyLink={() => copyLink(phone.session!.url)}
          onNewCode={phone.start}
          onClose={cancel}
        />
      )}

      {problems.length > 0 && (
        <ul className="space-y-1 text-sm text-red-400">
          {problems.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
      {notice && <p className="text-sm text-emerald-400">{notice}</p>}

      {(phase.kind === "review" || phase.kind === "saving") && (
        <div className="space-y-3">
          <p className="text-sm text-slate-400">
            {`Found ${rows.length} item${rows.length === 1 ? "" : "s"}. Fix anything that's wrong and uncheck what you don't want.`}
          </p>
          <ul className="space-y-2">
            {rows.map((row) => (
              <li
                key={row.key}
                className={`flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 p-3 ${
                  row.checked ? "bg-slate-800/40" : "opacity-60"
                }`}
              >
                <input
                  type="checkbox"
                  checked={row.checked}
                  disabled={phase.kind === "saving"}
                  onChange={(e) => updateRow(row.key, { checked: e.target.checked })}
                  aria-label={`Add ${row.name}`}
                  className="h-4 w-4 accent-amber-400"
                />
                <input
                  value={row.name}
                  disabled={phase.kind === "saving"}
                  onChange={(e) => updateRow(row.key, { name: e.target.value })}
                  aria-label="Ingredient name"
                  className={`${inputClass} min-w-36 flex-1`}
                />
                <input
                  value={row.quantity}
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Qty"
                  disabled={phase.kind === "saving"}
                  onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
                  aria-label="Quantity"
                  className={`${inputClass} w-20`}
                />
                <input
                  value={row.unit}
                  placeholder="Unit"
                  disabled={phase.kind === "saving"}
                  onChange={(e) => updateRow(row.key, { unit: e.target.value })}
                  aria-label="Unit"
                  className={`${inputClass} w-24`}
                />
                <select
                  value={row.category}
                  disabled={phase.kind === "saving"}
                  onChange={(e) =>
                    updateRow(row.key, { category: e.target.value as IngredientCategory })
                  }
                  aria-label="Category"
                  className={inputClass}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
                {row.alreadyHave && (
                  <span className="w-full text-xs text-amber-300/80">
                    Already in your pantry. Check it to update its quantity.
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleSave}
              disabled={phase.kind === "saving" || checkedCount === 0}
              className="rounded-xl bg-amber-400 px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-amber-300 active:scale-95 disabled:opacity-50"
            >
              {phase.kind === "saving"
                ? "Saving…"
                : `Add ${checkedCount} item${checkedCount === 1 ? "" : "s"} to pantry`}
            </button>
            <button
              type="button"
              onClick={cancel}
              disabled={phase.kind === "saving"}
              className="rounded-xl px-4 py-3 text-sm text-slate-400 transition hover:bg-slate-800 hover:text-slate-200 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Phone handoff panel (Issue #17) ──────────────────────
// The QR code while waiting for the first photo, then a one-line status.
function PhoneHandoffPanel({
  qrDataUrl,
  url,
  state,
  photosReceived,
  phoneDone,
  msLeft,
  linkCopied,
  hasItems,
  onCopyLink,
  onNewCode,
  onClose,
}: {
  qrDataUrl: string;
  url: string;
  state: "open" | "expired" | "ended";
  photosReceived: number;
  phoneDone: boolean;
  msLeft: number;
  linkCopied: boolean;
  hasItems: boolean;
  onCopyLink: () => void;
  onNewCode: () => void;
  onClose: () => void;
}) {
  const photoCount = `${photosReceived} photo${photosReceived === 1 ? "" : "s"} received`;

  let status: string;
  if (phoneDone) status = `Your phone is done: ${photoCount}.`;
  else if (state === "expired") status = "This QR code has expired.";
  else if (state === "ended") status = "This QR code was replaced or cancelled.";
  else if (photosReceived === 0) status = "Waiting for your phone…";
  else status = `${photoCount}. Keep going on your phone, or tap Done there.`;

  const showQr = state === "open" && !phoneDone && photosReceived === 0;

  return (
    <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
      {showQr && (
        <div className="flex flex-wrap items-center gap-4">
          {/* Dark on white with a margin, inside the dark card: phone cameras
              read it far more reliably than a light-on-dark code. */}
          <Image
            src={qrDataUrl}
            alt="QR code to open the photo scanner on your phone"
            width={176}
            height={176}
            unoptimized
            className="rounded-lg bg-white"
          />
          <div className="min-w-48 flex-1 space-y-2 text-sm text-slate-300">
            <p className="font-semibold text-slate-100">{"Scan this with your phone's camera"}</p>
            <p className="text-slate-400">
              Take photos on your phone, and the items will show up here to review.
            </p>
            <button
              type="button"
              onClick={onCopyLink}
              className="text-xs text-amber-300 underline underline-offset-4"
            >
              {linkCopied ? "Link copied" : "Copy link"}
            </button>
            <span className="sr-only">{url}</span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-slate-300" aria-live="polite">
          {status}
          {state === "open" && !phoneDone && (
            <span className="ml-2 text-xs text-slate-500">
              {`Code expires in ${formatTimeLeft(msLeft)}`}
            </span>
          )}
        </p>
        <div className="flex gap-2">
          {(state === "expired" || state === "ended") && (
            <button
              type="button"
              onClick={onNewCode}
              className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-amber-300"
            >
              New code
            </button>
          )}
          {!hasItems && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
