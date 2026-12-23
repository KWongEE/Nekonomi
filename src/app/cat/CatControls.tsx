"use client";

// Renaming the cat and picking its coat, on /cat (Issue #21). Anyone who
// shares the cat can change both.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { changeCatCoat, setCatName } from "./actions";
import { CAT_NAME_MAX, COAT_LABELS } from "./cat-state";
import { CAT_COATS, type CatCoat } from "./coats";
import { PALETTES } from "./pixels";

export function CatName({ name }: { name: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { ok } = await setCatName(value);
      if (!ok) throw new Error();
      setEditing(false);
      router.refresh();
    } catch {
      setError(`Use 1 to ${CAT_NAME_MAX} characters.`);
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex items-baseline gap-3">
        <h2 className="text-xl font-bold text-slate-50">{name}</h2>
        <button
          type="button"
          onClick={() => {
            setValue(name);
            setEditing(true);
          }}
          className="text-xs text-amber-300 underline underline-offset-4 hover:text-amber-200"
        >
          Rename
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="flex flex-wrap items-center gap-2">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={CAT_NAME_MAX}
        aria-label="Cat's name"
        autoFocus
        disabled={saving}
        className="w-40 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none disabled:opacity-50"
      />
      <button
        type="submit"
        disabled={saving}
        className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-amber-300 disabled:opacity-50"
      >
        {saving ? "Saving…" : "Save"}
      </button>
      <button type="button" onClick={() => setEditing(false)} disabled={saving} className="text-sm text-slate-400 hover:text-slate-200">
        Cancel
      </button>
      {error && (
        <p className="w-full text-xs text-red-400" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function CoatPicker({ coat }: { coat: CatCoat }) {
  const router = useRouter();
  const [saving, setSaving] = useState<CatCoat | null>(null);

  async function pick(next: CatCoat) {
    if (next === coat || saving) return;
    setSaving(next);
    try {
      await changeCatCoat(next);
      router.refresh();
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Coat">
      {CAT_COATS.map((c) => {
        const p = PALETTES[c];
        const active = (saving ?? coat) === c;
        return (
          <button
            key={c}
            type="button"
            onClick={() => pick(c)}
            aria-pressed={active}
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs capitalize transition ${
              active ? "bg-amber-400/15 text-amber-200 ring-1 ring-amber-400" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            }`}
          >
            <span
              aria-hidden
              className="h-3.5 w-3.5 rounded-full ring-1 ring-black/30"
              style={{
                background:
                  c === "calico"
                    ? `conic-gradient(${p.f} 0 50%, ${p.s} 0 75%, ${p.c} 0)`
                    : c === "orange"
                      ? `repeating-linear-gradient(90deg, ${p.f} 0 3px, ${p.t} 0 5px)`
                      : p.f,
              }}
            />
            {COAT_LABELS[c]}
          </button>
        );
      })}
    </div>
  );
}
