"use client";

// "I cooked" / "I ate out" on the home page (Issue #18): log a meal with an
// optional name, for today or up to a week back.
import { useState } from "react";
import Link from "next/link";
import type { MealKind } from "@/db/schema";
import { logMeal } from "./cat/actions";
import { MAX_DAYS_BACK, MEAL_NAME_MAX, addDays, localToday, mealDisplayName } from "./cat/meals";

type DateOption = { value: string; label: string };

/** Today, Yesterday, then weekday names, using the browser's own calendar. */
function dateOptions(today: string): DateOption[] {
  return Array.from({ length: MAX_DAYS_BACK + 1 }, (_, daysAgo) => {
    const value = addDays(today, -daysAgo);
    const label =
      daysAgo === 0
        ? "Today"
        : daysAgo === 1
          ? "Yesterday"
          : new Date(`${value}T00:00:00Z`).toLocaleDateString("en-US", {
              weekday: "long",
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            });
    return { value, label };
  });
}

const KIND_LABELS: Record<MealKind, { button: string; placeholder: string }> = {
  cooked: { button: "🍳 I cooked", placeholder: "What did you make? (optional)" },
  out: { button: "🍜 I ate out", placeholder: "Where or what? (optional)" },
};

export function LogMealButtons() {
  // The form, with dates worked out from the browser's clock when it opens
  // (not while rendering, so the server and browser never disagree).
  const [form, setForm] = useState<{ kind: MealKind; today: string; dates: DateOption[] } | null>(
    null
  );
  const [name, setName] = useState("");
  const [eatenOn, setEatenOn] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function open(kind: MealKind) {
    const today = localToday();
    setForm({ kind, today, dates: dateOptions(today) });
    setName("");
    setEatenOn(today);
    setError(null);
    setNotice(null);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const result = await logMeal({ kind: form.kind, name, eatenOn, today: form.today });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const when = form.dates.find((d) => d.value === eatenOn)?.label.toLowerCase() ?? eatenOn;
      setNotice(`Logged ${mealDisplayName(form.kind, name.trim() || null)} (${when}).`);
      setForm(null);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm text-slate-100 placeholder-slate-500 outline-none ring-amber-400 transition focus:border-amber-400 focus:ring-1 disabled:opacity-50";

  return (
    <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-widest text-slate-400">
        What did you eat?
      </h2>

      {!form && (
        <div className="flex flex-wrap gap-3">
          {(["cooked", "out"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => open(kind)}
              className="flex-1 rounded-xl border border-slate-700 px-5 py-3 text-sm font-semibold text-slate-100 transition hover:border-amber-400 hover:text-amber-300 active:scale-95"
            >
              {KIND_LABELS[kind].button}
            </button>
          ))}
        </div>
      )}

      {form && (
        <form onSubmit={save} className="space-y-3">
          <p className="text-sm font-semibold text-slate-200">{KIND_LABELS[form.kind].button}</p>
          <div className="flex flex-wrap gap-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={MEAL_NAME_MAX}
              placeholder={KIND_LABELS[form.kind].placeholder}
              aria-label="Meal name"
              disabled={saving}
              autoFocus
              className={`${inputClass} min-w-48 flex-1`}
            />
            <select
              value={eatenOn}
              onChange={(e) => setEatenOn(e.target.value)}
              aria-label="When"
              disabled={saving}
              className={inputClass}
            >
              {form.dates.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-amber-400 px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-amber-300 active:scale-95 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Log meal"}
            </button>
            <button
              type="button"
              onClick={() => setForm(null)}
              disabled={saving}
              className="rounded-xl px-4 py-3 text-sm text-slate-400 transition hover:bg-slate-800 hover:text-slate-200 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}
      {notice && (
        <p className="text-sm text-emerald-400">
          {`${notice} `}
          <Link href="/cat" className="underline underline-offset-4 hover:text-emerald-300">
            See your meal log
          </Link>
        </p>
      )}
    </div>
  );
}
