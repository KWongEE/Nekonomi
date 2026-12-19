"use client";

// A meal's cuisine (Issue #23): a small dropdown on your own meals, plain
// text on other people's. Empty (not worked out yet) shows as Unknown.
import { useState } from "react";
import { CUISINES, type Cuisine } from "./cuisines";
import { setMealCuisine } from "./actions";

const pill = "rounded-full border border-slate-700 px-2 py-0.5 text-[11px] text-slate-400";

export function CuisinePicker({
  mealId,
  mealName,
  cuisine,
  editable,
}: {
  mealId: string;
  mealName: string;
  cuisine: Cuisine | null;
  editable: boolean;
}) {
  const [value, setValue] = useState<Cuisine>(cuisine ?? "Unknown");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!editable) return <span className={pill}>{value}</span>;

  async function change(next: Cuisine) {
    const previous = value;
    setValue(next);
    setSaving(true);
    setFailed(false);
    try {
      const result = await setMealCuisine(mealId, next);
      if (!result.ok) throw new Error();
    } catch {
      setValue(previous);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <select
      value={value}
      onChange={(e) => change(e.target.value as Cuisine)}
      disabled={saving}
      aria-label={`Cuisine for ${mealName}`}
      title={failed ? "Couldn't save. Try again." : undefined}
      className={`${pill} cursor-pointer bg-slate-900 outline-none transition hover:border-amber-400 hover:text-amber-300 focus:border-amber-400 disabled:opacity-50 ${
        failed ? "border-red-500 text-red-400" : ""
      }`}
    >
      {CUISINES.map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </select>
  );
}
