"use client";

// This week's Tasties on the home page (Issue #20), with the allowance
// changed in place. Going over the allowance is shown plainly: no warning
// colors, nothing blocked.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { setTastieAllowance } from "./cat/actions";
import { MAX_TASTIES, MIN_TASTIES } from "./cat/tasties";
import { TastieTokens } from "./cat/TastieTokens";

const OPTIONS = Array.from({ length: MAX_TASTIES - MIN_TASTIES + 1 }, (_, i) => MIN_TASTIES + i);

export function TastiesCard({ used, allowance }: { used: number; allowance: number }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(allowance);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const { ok } = await setTastieAllowance(value);
      if (!ok) throw new Error();
      setEditing(false);
      router.refresh();
    } catch {
      setError("Couldn't save that. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-slate-200">
          <span className="font-semibold">This week:</span> {used} of {allowance}{" "}
          {allowance === 1 ? "Tastie" : "Tasties"} used
        </p>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setValue(allowance);
              setEditing(true);
            }}
            className="text-xs text-amber-300 underline underline-offset-4 hover:text-amber-200"
          >
            Change
          </button>
        )}
      </div>
      <TastieTokens used={used} allowance={allowance} />
      <p className="text-xs text-slate-500">
        Tasties are the meals out you&apos;re happy to have each week. Each &quot;I ate out&quot; uses one.
      </p>

      {editing && (
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 pt-3">
          <label htmlFor="tastie-allowance" className="text-sm text-slate-300">
            Tasties a week
          </label>
          <select
            id="tastie-allowance"
            value={value}
            onChange={(e) => setValue(Number(e.target.value))}
            disabled={saving}
            className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none disabled:opacity-50"
          >
            {OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-amber-300 active:scale-95 disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            disabled={saving}
            className="text-sm text-slate-400 hover:text-slate-200"
          >
            Cancel
          </button>
          <p className="w-full text-xs text-slate-500">Starts this week. Earlier weeks keep their old number.</p>
          {error && (
            <p className="w-full text-xs text-red-400" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
