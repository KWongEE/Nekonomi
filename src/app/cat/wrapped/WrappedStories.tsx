"use client";

// Nekonomi Wrapped (Issue #24) as stories: one full-screen card at a time,
// with progress bars across the top. Tap the right side (or press →) for the
// next card and the left side (or ←) for the previous one, or swipe on a
// phone. Cards never move on by themselves. The entrance animation only plays
// with motion allowed (motion-safe:), and the cats are still frames then.
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CatCoat } from "../coats";
import { CatSprite } from "../CatSprite";
import { EatingCat } from "../EatingCat";
import { DishIcon } from "../DishIcon";
import { SHAPES } from "../cat-state";
import { mealSprite, type DishSprite } from "../sprites";
import { MONTHS, WEEKDAYS, journeyCaption, percent, type Wrapped } from "../wrapped";
import { CuisineDonut, WeekdayBars } from "./Charts";

type Card = { id: string; tone: string; body: ReactNode };

const SWIPE_PX = 40;

function times(n: number): string {
  return n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;
}

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function Big({ children }: { children: ReactNode }) {
  return <p className="text-5xl font-black tracking-tight text-slate-50 sm:text-6xl">{children}</p>;
}

function Kicker({ children }: { children: ReactNode }) {
  return <p className="text-sm font-semibold uppercase tracking-widest text-amber-300">{children}</p>;
}

function Note({ children }: { children: ReactNode }) {
  return <p className="text-base text-slate-300">{children}</p>;
}

/** The cards for this Wrapped, leaving out any without enough data. */
function buildCards(
  w: Wrapped,
  cat: { name: string; coat: CatCoat },
  favoriteSprite: DishSprite | null
): Card[] {
  const yearText = w.soFar ? `${w.year} so far` : `${w.year}`;
  const cards: Card[] = [];

  cards.push({
    id: "intro",
    tone: "from-amber-500/30 to-slate-950",
    body: (
      <>
        <Kicker>Nekonomi Wrapped</Kicker>
        <Big>Your {yearText}</Big>
        <div className="py-2">
          <CatSprite name={cat.name} coat={cat.coat} shape={w.journey?.to.shape ?? 2} level={3} scale={5} />
        </div>
        <Note>A look back at everything you ate{w.soFar ? " this year, so far" : ""}. Tap to begin.</Note>
      </>
    ),
  });

  if (!w.enough) {
    cards.push({
      id: "not-enough",
      tone: "from-slate-700/40 to-slate-950",
      body: (
        <>
          <Kicker>Not enough meals yet</Kicker>
          <Big>{w.total} {w.total === 1 ? "meal" : "meals"}</Big>
          <Note>
            Wrapped needs at least 10 meals logged in {w.year}. Keep logging what you eat, and {cat.name} will have a
            story to tell.
          </Note>
        </>
      ),
    });
    return cards;
  }

  cards.push({
    id: "totals",
    tone: "from-emerald-500/30 to-slate-950",
    body: (
      <>
        <Kicker>You logged</Kicker>
        <Big>{w.total} meals</Big>
        <Note>
          🍳 {w.cooked} home-cooked · 🍜 {w.out} eaten out
        </Note>
        <p className="text-2xl font-bold text-emerald-300">{w.homeShare}% cooked at home</p>
      </>
    ),
  });

  if (w.cuisines) {
    const top = w.cuisines.counts[0];
    cards.push({
      id: "cuisine",
      tone: "from-rose-500/30 to-slate-950",
      body: (
        <>
          <Kicker>Your top cuisine</Kicker>
          <Big>{w.cuisines.top}</Big>
          <Note>
            {top.count} of {w.cuisines.known} meals ({percent(top.count, w.cuisines.known)}%)
          </Note>
          <CuisineDonut counts={w.cuisines.counts} />
        </>
      ),
    });
  }

  if (w.favoriteCooked) {
    const fav = w.favoriteCooked;
    cards.push({
      id: "favorite-cooked",
      tone: "from-orange-500/30 to-slate-950",
      body: (
        <>
          <Kicker>Your favorite home-cooked meal</Kicker>
          <Big>{fav.name}</Big>
          <Note>You made it {times(fav.count)}.</Note>
          <div className="flex items-end gap-6 py-2">
            <DishIcon meal={mealSprite("cooked", favoriteSprite)} size={128} />
            <EatingCat
              name={cat.name}
              coat={cat.coat}
              shape={w.journey?.to.shape ?? 2}
              level={3}
              scale={4}
              eatNow={{ kind: "cooked", sprite: favoriteSprite }}
            />
          </div>
        </>
      ),
    });
  }

  if (w.favoriteOut) {
    const fav = w.favoriteOut;
    cards.push({
      id: "favorite-out",
      tone: "from-sky-500/30 to-slate-950",
      body: (
        <>
          <Kicker>Your favorite meal out</Kicker>
          <Big>{fav.name}</Big>
          <Note>You went {times(fav.count)}.</Note>
          <DishIcon meal={mealSprite("out", null)} size={128} />
        </>
      ),
    });
  }

  if (w.eatOutDay) {
    cards.push({
      id: "eat-out-day",
      tone: "from-violet-500/30 to-slate-950",
      body: (
        <>
          <Kicker>When you eat out</Kicker>
          <Big>{WEEKDAYS[w.eatOutDay.weekday]}s</Big>
          <Note>You mostly ate out on {WEEKDAYS[w.eatOutDay.weekday]}s.</Note>
          <WeekdayBars counts={w.eatOutDay.counts} highlight={w.eatOutDay.weekday} />
        </>
      ),
    });
  }

  if (w.streak) {
    cards.push({
      id: "streak",
      tone: "from-lime-500/30 to-slate-950",
      body: (
        <>
          <Kicker>Longest home-cooking streak</Kicker>
          <Big>{w.streak.days} days</Big>
          <Note>
            In a row, from {shortDate(w.streak.from)} to {shortDate(w.streak.to)}, with at least one home-cooked meal
            every day.
          </Note>
        </>
      ),
    });
  }

  if (w.bestMonth) {
    const m = w.bestMonth;
    cards.push({
      id: "best-month",
      tone: "from-teal-500/30 to-slate-950",
      body: (
        <>
          <Kicker>Your best month</Kicker>
          <Big>{MONTHS[m.month - 1]}</Big>
          <Note>
            {m.cooked} of {m.total} meals cooked at home ({percent(m.cooked, m.total)}%), your highest of the year.
          </Note>
        </>
      ),
    });
  }

  if (w.tasties) {
    cards.push({
      id: "tasties",
      tone: "from-pink-500/30 to-slate-950",
      body: (
        <>
          <Kicker>🍡 Tasties</Kicker>
          <Big>
            {w.tasties.within} of {w.tasties.weeks}
          </Big>
          <Note>
            {w.tasties.weeks === 1 ? "week" : "weeks"} within your eating-out allowance
            {w.soFar ? ", counting weeks that are over" : ""}.
          </Note>
        </>
      ),
    });
  }

  if (w.journey) {
    const j = w.journey;
    cards.push({
      id: "journey",
      tone: "from-amber-400/30 to-slate-950",
      body: (
        <>
          <Kicker>{cat.name}&apos;s journey</Kicker>
          <div className="flex items-end justify-center gap-4 py-2 sm:gap-8">
            {[j.from, j.to].map((point, i) => (
              <div key={i} className="flex flex-col items-center gap-2">
                <CatSprite name={cat.name} coat={cat.coat} shape={point.shape} level={3} scale={3} still />
                <p className="text-lg font-bold text-slate-50">{SHAPES[point.shape]}</p>
                <p className="text-xs text-slate-400">{shortDate(point.date)}</p>
              </div>
            ))}
          </div>
          <Note>{journeyCaption(cat.name, j)}</Note>
        </>
      ),
    });
  }

  cards.push({
    id: "title",
    tone: "from-amber-500/40 to-slate-950",
    body: (
      <>
        <Kicker>Your title for {yearText}</Kicker>
        <Big>{w.title}</Big>
      </>
    ),
  });

  const stats = [
    { label: "meals logged", value: String(w.total) },
    { label: "home-cooked", value: `${w.homeShare}%` },
    w.cuisines && { label: "top cuisine", value: w.cuisines.top },
    w.streak && { label: "day streak", value: String(w.streak.days) },
  ].filter((s): s is { label: string; value: string } => !!s);

  cards.push({
    id: "summary",
    tone: "from-slate-600/40 to-slate-950",
    body: (
      <>
        <Kicker>Nekonomi Wrapped · {yearText}</Kicker>
        <p className="text-4xl font-black tracking-tight text-amber-300">{w.title}</p>
        <div className="flex items-end gap-4">
          {w.favoriteCooked && <DishIcon meal={mealSprite("cooked", favoriteSprite)} size={72} />}
          <CatSprite name={cat.name} coat={cat.coat} shape={w.journey?.to.shape ?? 2} level={3} scale={3} still />
        </div>
        <dl className="grid w-full grid-cols-2 gap-3">
          {stats.map((s) => (
            <div key={s.label} className="rounded-xl bg-slate-900/70 px-4 py-3">
              <dt className="text-xs uppercase tracking-wide text-slate-400">{s.label}</dt>
              <dd className="truncate text-2xl font-bold text-slate-50">{s.value}</dd>
            </div>
          ))}
        </dl>
      </>
    ),
  });

  return cards;
}

export function WrappedStories({
  wrapped,
  cat,
  favoriteSprite,
}: {
  wrapped: Wrapped;
  cat: { name: string; coat: CatCoat };
  favoriteSprite: DishSprite | null;
}) {
  const cards = buildCards(wrapped, cat, favoriteSprite);
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);
  const last = cards.length - 1;

  const go = (step: 1 | -1) => setIndex((i) => Math.min(Math.max(i + step, 0), last));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (step) setIndex((i) => Math.min(Math.max(i + step, 0), last));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]);

  const card = cards[index];

  return (
    <div
      className={`relative flex min-h-dvh flex-col bg-slate-950 bg-gradient-to-b ${card.tone} text-slate-100`}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const start = touchX.current;
        touchX.current = null;
        if (start === null) return;
        const dx = e.changedTouches[0].clientX - start;
        if (Math.abs(dx) >= SWIPE_PX) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className="mx-auto w-full max-w-lg px-4 pt-4">
        <div className="flex gap-1" aria-hidden>
          {cards.map((c, i) => (
            <div key={c.id} className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100/20">
              <div className={`h-full rounded-full bg-slate-100 ${i <= index ? "w-full" : "w-0"}`} />
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between text-sm">
          <span className="text-slate-400">
            {index + 1} / {cards.length}
          </span>
          <Link href="/cat" className="relative z-20 rounded-lg px-2 py-1 text-slate-300 hover:bg-slate-100/10" aria-label="Close Wrapped">
            ✕
          </Link>
        </div>
      </div>

      <section
        key={card.id}
        aria-live="polite"
        aria-label={`Card ${index + 1} of ${cards.length}`}
        className="mx-auto flex w-full max-w-lg flex-1 flex-col items-start justify-center gap-5 px-6 pb-24 motion-safe:animate-card-in"
      >
        {card.body}
        {index === last && (
          <div className="relative z-20 flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIndex(0)}
              className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-amber-300"
            >
              Watch again
            </button>
            <Link href="/cat" className="rounded-xl px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-100/10">
              Back to the Meal Log
            </Link>
          </div>
        )}
      </section>

      {/* Tap zones: left third goes back, the rest goes forward. */}
      <button
        type="button"
        aria-label="Previous card"
        disabled={index === 0}
        onClick={() => go(-1)}
        className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-w-resize disabled:cursor-default"
      />
      <button
        type="button"
        aria-label="Next card"
        disabled={index === last}
        onClick={() => go(1)}
        className="absolute inset-y-0 right-0 z-10 w-2/3 cursor-e-resize disabled:cursor-default"
      />
    </div>
  );
}
