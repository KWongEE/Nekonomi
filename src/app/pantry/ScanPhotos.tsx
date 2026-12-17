"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { IngredientCategory } from "@/db/schema";
import { CATEGORIES } from "./categories";
import {
  MAX_PHOTOS_PER_SCAN,
  MAX_UPLOAD_BYTES,
  RESIZE_LONG_EDGE_PX,
  mergeScannedItems,
  type ScannedItem,
} from "./scan";
import { saveScannedItems, scanPantryPhoto } from "./scan-actions";

type ReviewRow = {
  key: number;
  checked: boolean;
  alreadyHave: boolean;
  name: string;
  quantity: string;
  unit: string;
  category: IngredientCategory;
};

type Phase =
  | { kind: "idle" }
  | { kind: "scanning"; current: number; total: number }
  | { kind: "review" }
  | { kind: "saving" };

// ─── Browser-side resize ──────────────────────────────────
// Phone photos are 3–8 MB; this turns each into a JPEG of a few hundred KB
// before upload, which keeps it under the Server Action body limit and cuts
// the Claude API's image token cost roughly in half.
async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Some browsers (e.g. Safari with HEIC) decode via <img> but not createImageBitmap.
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

async function resizePhoto(file: File): Promise<Blob> {
  const image = await decodeImage(file);
  const width = "naturalWidth" in image ? image.naturalWidth : image.width;
  const height = "naturalHeight" in image ? image.naturalHeight : image.height;
  const scale = Math.min(1, RESIZE_LONG_EDGE_PX / Math.max(width, height));

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  if ("close" in image) image.close();

  for (const quality of [0.8, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (blob && blob.size <= MAX_UPLOAD_BYTES) return blob;
  }
  throw new Error("too large");
}

// ─── Component ────────────────────────────────────────────
export function ScanPhotos({ existingNames }: { existingNames: string[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [photosLeftToday, setPhotosLeftToday] = useState<number | null>(null);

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

    const alreadyOwned = new Set(existingNames);
    const merged = mergeScannedItems(results);
    setRows(
      merged.map((item, i) => ({
        key: i,
        // Items the household already has start unchecked, so saving doesn't
        // overwrite their quantity unless the user opts in.
        checked: !alreadyOwned.has(item.name),
        alreadyHave: alreadyOwned.has(item.name),
        name: item.name,
        quantity: item.quantity === null ? "" : String(item.quantity),
        unit: item.unit ?? "",
        category: item.category,
      }))
    );
    setProblems(problemsFound);
    setPhase(merged.length > 0 ? { kind: "review" } : { kind: "idle" });
  }

  function updateRow(key: number, patch: Partial<ReviewRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function reset() {
    setRows([]);
    setProblems([]);
    setPhase({ kind: "idle" });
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

  return (
    <div className="space-y-4">
      {(phase.kind === "idle" || phase.kind === "scanning") && (
        <>
          <p className="text-sm text-slate-400">
            {`Take or upload up to ${MAX_PHOTOS_PER_SCAN} photos of your shelves, fridge or a grocery receipt. You'll check the list before anything is saved.`}
          </p>
          {photosLeftToday !== null && (
            <p className="text-xs text-slate-500">
              {`Your household has ${photosLeftToday} photo scan${photosLeftToday === 1 ? "" : "s"} left today.`}
            </p>
          )}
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
        </>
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
              onClick={reset}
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
