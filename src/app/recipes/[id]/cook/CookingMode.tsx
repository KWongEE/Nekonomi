"use client";

// Cooking Mode (Issue #19): scale the recipe, cook from it, then review what
// came out of the pantry. Everything here lives in the browser until the cook
// confirms; nothing is saved to the recipe, and leaving the page drops it.
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CookIngredient } from "@/lib/cook";
import { formatQuantity } from "@/lib/units";
import { dateOptions, localToday } from "@/app/cat/meals";
import { confirmCook } from "../../cook-actions";
import { EatingCat } from "@/app/cat/EatingCat";
import type { CatCoat } from "@/app/cat/coats";
import type { ShapeStep } from "@/app/cat/cat-state";
import type { DishSprite } from "@/app/cat/sprites";
import {
  MULTIPLIER_MAX,
  MULTIPLIER_MIN,
  MULTIPLIER_PRESETS,
  pantryChange,
  parseAmount,
  parseMultiplier,
  planRow,
  scaleAmount,
  type RowChoice,
  type RowPlan,
} from "../../cooking";

type Step = "cook" | "review" | "done";
type Answer = { choice: RowChoice | null; left: string; leftUnit: string };

const inputClass =
  "rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none disabled:opacity-50";
const card = "rounded-2xl border border-slate-800 bg-slate-900";
const heading = "text-sm font-semibold uppercase tracking-widest text-slate-400";

/** Instructions as steps: one per line, without any numbering already typed. */
function toSteps(instructions: string | null): string[] {
  return (instructions ?? "")
    .split(/\n+/)
    .map((line) => line.trim().replace(/^(step\s*)?\d+[.):]\s*|^[-•*]\s*/i, ""))
    .filter(Boolean);
}

// The browser's date, read on the client only (the server has no idea of
// the cook's time zone), so server and browser renders never disagree.
const noSubscribe = () => () => {};
function useLocalToday(): string | null {
  return useSyncExternalStore(noSubscribe, () => localToday(), () => null);
}

/** Keeps the screen on while Cooking Mode is open, where the browser supports it. */
function useWakeLock() {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let active = true;
    const request = async () => {
      try {
        const next = await navigator.wakeLock.request("screen");
        if (active) lock = next;
        else void next.release();
      } catch {
        // Refused (e.g. low battery): the screen just dims as usual.
      }
    };
    // The browser drops the lock when the tab is hidden; take it again on return.
    const onVisible = () => {
      if (document.visibilityState === "visible") void request();
    };
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, []);
}

export function CookingMode({
  recipeId,
  instructions,
  ingredients,
  startAtReview,
  cat,
}: {
  recipeId: string;
  instructions: string | null;
  ingredients: CookIngredient[];
  startAtReview: boolean;
  // The household's cat, which eats the dish after confirming (Issue #25).
  cat: { name: string; coat: CatCoat; shape: ShapeStep };
}) {
  const router = useRouter();
  useWakeLock();

  const [step, setStep] = useState<Step>(startAtReview ? "review" : "cook");
  const [multiplier, setMultiplier] = useState(1);
  const [customMultiplier, setCustomMultiplier] = useState("");
  // Amounts changed for this cook, as typed. Optional ingredients start at 0.
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(ingredients.filter((i) => i.optional).map((i) => [i.id, "0"]))
  );
  const [struck, setStruck] = useState<Set<string>>(new Set());
  const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set());
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [grocery, setGrocery] = useState<Record<string, boolean>>({});
  const [eatenOn, setEatenOn] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ summary: string; addedToGrocery: boolean; sprite: DishSprite | null } | null>(null);

  const today = useLocalToday();
  const dates = useMemo(() => (today ? dateOptions(today) : []), [today]);
  const steps = useMemo(() => toSteps(instructions), [instructions]);

  // Each ingredient's amount for this cook and what it does to the pantry.
  const rows = ingredients.map((item) => {
    const scaled = scaleAmount(item.quantity, multiplier);
    const text = amounts[item.id] ?? (scaled === null ? "" : String(scaled));
    const used = text.trim() === "" ? null : parseAmount(text);
    const invalid = text.trim() !== "" && used === null;
    const plan: RowPlan = invalid ? { kind: "unused" } : planRow(used, item.unit, item.pantry);
    const raw = answers[item.id];
    const answer = raw?.choice ? { choice: raw.choice, left: parseAmount(raw.left), leftUnit: raw.leftUnit } : null;
    const change = invalid ? null : pantryChange(plan, item.pantry, answer);
    const leftInvalid = raw?.choice === "some" && plan.kind === "ask" && parseAmount(raw.left) === null;
    return { item, text, used, invalid, plan, answer: raw, change, leftInvalid };
  });

  const problem = rows.find((r) => r.invalid)
    ? "Check the amounts: they need to be numbers from 0 up."
    : rows.find((r) => r.leftInvalid)
      ? "Say how much is left, or pick another option."
      : rows.find((r) => r.change === null)
        ? "Pick All gone, Some left or Unchanged for each highlighted item."
        : null;

  function setAmount(id: string, value: string) {
    setAmounts((prev) => ({ ...prev, [id]: value }));
  }

  function chooseMultiplier(value: number) {
    setMultiplier(value);
    setCustomMultiplier("");
    // Amounts the cook typed are for the old multiplier, so they start over.
    setAmounts(Object.fromEntries(ingredients.filter((i) => i.optional).map((i) => [i.id, "0"])));
  }

  function toggle<T>(set: Set<T>, value: T): Set<T> {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  }

  function answer(id: string, patch: Partial<Answer>) {
    const blank: Answer = { choice: null, left: "", leftUnit: "" };
    setAnswers((prev) => ({ ...prev, [id]: { ...blank, ...prev[id], ...patch } }));
  }

  async function confirm() {
    if (problem || !today || saving) return;
    setSaving(true);
    setError(null);
    try {
      const response = await confirmCook({
        recipeId,
        multiplier,
        eatenOn: eatenOn ?? today,
        today,
        rows: rows.map((r) => ({
          recipeIngredientId: r.item.id,
          used: r.used,
          choice: r.answer?.choice ?? null,
          left: r.answer?.left ?? null,
          leftUnit: r.answer?.leftUnit || null,
          addToGrocery: grocery[r.item.id] === true,
        })),
      });
      if (response.ok) {
        setResult({ summary: response.summary, addedToGrocery: response.addedToGrocery, sprite: response.sprite });
        setStep("done");
      } else {
        setError(response.error);
        // The pantry may have changed under us: fetch it again.
        router.refresh();
      }
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  if (step === "done" && result) {
    return (
      <div className={`${card} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center gap-4">
          {/* Just fed, so Full. It eats the recipe's drawing, or a generic dish while that's being made. */}
          <EatingCat
            name={cat.name}
            coat={cat.coat}
            shape={cat.shape}
            level={3}
            scale={3}
            eatNow={{ kind: "cooked", sprite: result.sprite }}
          />
          <div className="min-w-0 flex-1 space-y-2">
            <h2 className={heading}>Logged 🍳</h2>
            <p className="text-sm text-slate-200" role="status">
              {result.summary}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/pantry" className="rounded-xl bg-slate-800 px-4 py-2 text-slate-200 hover:bg-slate-700">
            Pantry
          </Link>
          <Link href="/cat" className="rounded-xl bg-slate-800 px-4 py-2 text-slate-200 hover:bg-slate-700">
            Meal log
          </Link>
          {result.addedToGrocery && (
            <Link href="/grocery" className="rounded-xl bg-slate-800 px-4 py-2 text-slate-200 hover:bg-slate-700">
              Grocery list
            </Link>
          )}
          <Link
            href={`/recipes/${recipeId}`}
            className="rounded-xl bg-slate-800 px-4 py-2 text-slate-200 hover:bg-slate-700"
          >
            Back to recipe
          </Link>
        </div>
      </div>
    );
  }

  const multiplierPicker = (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Multiplier">
      {MULTIPLIER_PRESETS.map((value) => (
        <button
          key={value}
          type="button"
          onClick={() => chooseMultiplier(value)}
          aria-pressed={multiplier === value && customMultiplier === ""}
          className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
            multiplier === value && customMultiplier === ""
              ? "bg-amber-400 text-slate-900"
              : "bg-slate-800 text-slate-300 hover:bg-slate-700"
          }`}
        >
          {value === 0.5 ? "½" : value}×
        </button>
      ))}
      <label className="flex items-center gap-2 text-sm text-slate-400">
        Custom
        <input
          type="number"
          inputMode="decimal"
          min={MULTIPLIER_MIN}
          max={MULTIPLIER_MAX}
          step="0.25"
          value={customMultiplier}
          onChange={(e) => {
            const value = e.target.value;
            const parsed = parseMultiplier(value);
            if (parsed !== null) chooseMultiplier(parsed);
            setCustomMultiplier(value);
          }}
          placeholder="1.5"
          aria-label="Custom multiplier"
          aria-invalid={customMultiplier !== "" && parseMultiplier(customMultiplier) === null}
          className={`${inputClass} w-20`}
        />
        ×
      </label>
      {customMultiplier !== "" && parseMultiplier(customMultiplier) === null && (
        <span className="text-xs text-red-400">
          From {MULTIPLIER_MIN} to {MULTIPLIER_MAX}
        </span>
      )}
    </div>
  );

  if (step === "cook") {
    return (
      <div className="space-y-6">
        <div className={`${card} space-y-3 p-5`}>
          <h2 className={heading}>How much are you making?</h2>
          {multiplierPicker}
        </div>

        <div className={`${card} overflow-hidden`}>
          <div className="border-b border-slate-800 px-5 py-3">
            <h2 className={heading}>Ingredients</h2>
            <p className="mt-1 text-xs text-slate-500">Tap an ingredient to tick it off. Change any amount for this cook.</p>
          </div>
          <ul>
            {rows.map(({ item, text, invalid }, i) => (
              <li
                key={item.id}
                className={`flex items-center gap-3 px-5 py-3 ${i !== 0 ? "border-t border-slate-800/60" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => setStruck((s) => toggle(s, item.id))}
                  aria-pressed={struck.has(item.id)}
                  className={`flex-1 text-left text-sm font-medium capitalize transition ${
                    struck.has(item.id) ? "text-slate-600 line-through" : "text-slate-100"
                  }`}
                >
                  {item.name}
                  {item.optional && (
                    <span className="ml-2 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-normal uppercase tracking-wide text-slate-500 no-underline">
                      Optional
                    </span>
                  )}
                </button>
                <AmountField
                  label={item.name}
                  value={text}
                  unit={item.unit}
                  invalid={invalid}
                  onChange={(v) => setAmount(item.id, v)}
                />
              </li>
            ))}
          </ul>
        </div>

        {steps.length > 0 && (
          <div className={`${card} p-5`}>
            <h2 className={`${heading} mb-3`}>Steps</h2>
            <ol className="space-y-2">
              {steps.map((text, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => setDoneSteps((s) => toggle(s, i))}
                    aria-pressed={doneSteps.has(i)}
                    className={`flex w-full gap-3 rounded-xl px-3 py-2 text-left text-sm transition hover:bg-slate-800 ${
                      doneSteps.has(i) ? "text-slate-600 line-through" : "text-slate-200"
                    }`}
                  >
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold no-underline ${
                        doneSteps.has(i) ? "bg-emerald-500/20 text-emerald-400" : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {doneSteps.has(i) ? "✓" : i + 1}
                    </span>
                    <span>{text}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}

        <button
          type="button"
          onClick={() => setStep("review")}
          className="w-full rounded-xl bg-amber-400 px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-amber-300 active:scale-95"
        >
          Done cooking: update the pantry
        </button>
      </div>
    );
  }

  // Review
  return (
    <div className="space-y-6">
      <div className={`${card} space-y-3 p-5`}>
        <h2 className={heading}>How much did you make?</h2>
        {multiplierPicker}
      </div>

      <div className={`${card} overflow-hidden`}>
        <div className="border-b border-slate-800 px-5 py-3">
          <h2 className={heading}>What came out of the pantry</h2>
        </div>
        <ul>
          {rows.map((row, i) => (
            <ReviewRow
              key={row.item.id}
              first={i === 0}
              item={row.item}
              text={row.text}
              invalid={row.invalid}
              leftInvalid={row.leftInvalid}
              plan={row.plan}
              answer={row.answer}
              runsOut={row.change?.kind === "remove"}
              addToGrocery={grocery[row.item.id] === true}
              onAmount={(v) => setAmount(row.item.id, v)}
              onAnswer={(patch) => answer(row.item.id, patch)}
              onGrocery={(checked) => setGrocery((g) => ({ ...g, [row.item.id]: checked }))}
            />
          ))}
        </ul>
      </div>

      <div className={`${card} flex flex-wrap items-center gap-3 p-5`}>
        <label htmlFor="eaten-on" className="text-sm text-slate-300">
          Eaten
        </label>
        <select
          id="eaten-on"
          value={eatenOn ?? today ?? ""}
          onChange={(e) => setEatenOn(e.target.value)}
          disabled={!today || saving}
          className={inputClass}
        >
          {dates.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      {(problem || error) && (
        <p className="text-sm text-red-400" role="alert">
          {error ?? problem}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {!startAtReview && (
          <button
            type="button"
            onClick={() => setStep("cook")}
            disabled={saving}
            className="rounded-xl bg-slate-800 px-6 py-3 text-sm font-semibold text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            Back to cooking
          </button>
        )}
        <button
          type="button"
          onClick={confirm}
          disabled={saving || !!problem || !today}
          className="flex-1 rounded-xl bg-amber-400 px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-amber-300 active:scale-95 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Confirm"}
        </button>
      </div>
    </div>
  );
}

/**
 * An amount shown the friendly way ("⅓ cup"), which turns into a number
 * field when tapped.
 */
function AmountField({
  label,
  value,
  unit,
  invalid,
  onChange,
}: {
  label: string;
  value: string;
  unit: string | null;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const amount = parseAmount(value);

  if (editing || invalid) {
    return (
      <span className="flex items-center gap-2">
        <input
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setEditing(false)}
          aria-label={`Amount of ${label}`}
          aria-invalid={invalid}
          autoFocus
          className={`${inputClass} w-24 text-right ${invalid ? "border-red-500" : ""}`}
        />
        {unit && <span className="text-sm text-slate-400">{unit}</span>}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      aria-label={`Amount of ${label}: ${amount === null ? "none" : formatQuantity(amount, unit)}. Change`}
      className="rounded-lg px-2 py-1 text-sm text-slate-300 underline decoration-slate-700 decoration-dotted underline-offset-4 transition hover:bg-slate-800"
    >
      {amount === null ? (unit ? `— ${unit}` : "—") : formatQuantity(amount, unit)}
    </button>
  );
}

function pantryLabel(pantry: CookIngredient["pantry"]): string {
  if (!pantry) return "Not in your pantry";
  const quantity = pantry.quantity === null ? null : Number(pantry.quantity);
  if (quantity === null || !Number.isFinite(quantity)) return pantry.unit ? `Some (${pantry.unit})` : "In your pantry";
  return `${formatQuantity(quantity, pantry.unit)} in your pantry`;
}

const CHOICE_LABELS: [RowChoice, string][] = [
  ["gone", "All gone"],
  ["some", "Some left"],
  ["unchanged", "Unchanged"],
];

function ReviewRow({
  first,
  item,
  text,
  invalid,
  leftInvalid,
  plan,
  answer,
  runsOut,
  addToGrocery,
  onAmount,
  onAnswer,
  onGrocery,
}: {
  first: boolean;
  item: CookIngredient;
  text: string;
  invalid: boolean;
  leftInvalid: boolean;
  plan: RowPlan;
  answer: Answer | undefined;
  runsOut: boolean;
  addToGrocery: boolean;
  onAmount: (value: string) => void;
  onAnswer: (patch: Partial<Answer>) => void;
  onGrocery: (checked: boolean) => void;
}) {
  const choice = answer?.choice ?? (plan.kind === "ask" ? plan.defaultChoice : null);
  const needsAnswer = plan.kind === "ask" && choice === null;
  const pantryUnit = item.pantry?.unit?.trim() || null;

  return (
    <li
      className={`space-y-2 px-5 py-3 ${first ? "" : "border-t border-slate-800/60"} ${
        needsAnswer ? "bg-amber-400/5" : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium capitalize text-slate-100">{item.name}</span>
        <span className="flex items-center gap-2 text-xs text-slate-500">
          Used
          <AmountField label={item.name} value={text} unit={item.unit} invalid={invalid} onChange={onAmount} />
        </span>
      </div>
      <p className="text-xs text-slate-400">
        {pantryLabel(item.pantry)}
        {plan.kind === "unused" && !invalid && " · not used, left as it is"}
        {plan.kind === "auto" &&
          (plan.remaining > 0
            ? ` → ${formatQuantity(plan.remaining, item.pantry?.unit)} left`
            : " → runs out")}
      </p>
      {plan.kind === "auto" && plan.overdrawn && (
        <p className="text-xs text-amber-400">Uses more than your pantry has.</p>
      )}

      {plan.kind === "ask" && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`What's left of ${item.name}`}>
            {CHOICE_LABELS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={choice === value}
                onClick={() => onAnswer({ choice: value })}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  choice === value ? "bg-amber-400 text-slate-900" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {choice === "some" && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={answer?.left ?? ""}
                onChange={(e) => onAnswer({ left: e.target.value })}
                aria-label={`How much ${item.name} is left`}
                aria-invalid={leftInvalid}
                className={`${inputClass} w-24 text-right`}
              />
              {pantryUnit ? (
                <span>{pantryUnit} left</span>
              ) : (
                <>
                  <input
                    value={answer?.leftUnit ?? ""}
                    onChange={(e) => onAnswer({ leftUnit: e.target.value })}
                    placeholder="unit"
                    maxLength={50}
                    aria-label={`Unit for what's left of ${item.name}`}
                    className={`${inputClass} w-24`}
                  />
                  <span>left</span>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {runsOut && (
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={addToGrocery}
            onChange={(e) => onGrocery(e.target.checked)}
            className="h-4 w-4 accent-amber-400"
          />
          Add to grocery list?
        </label>
      )}
    </li>
  );
}

