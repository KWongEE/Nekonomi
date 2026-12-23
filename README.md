# 🍱 Nekonomi

**A smart Meal Planner & Pantry Manager built to reduce food waste and decision fatigue.**

> *Nekonomi* connects your pantry inventory directly with recipe selection to streamline meal planning and improve grocery shopping efficiency.

---

## 💡 The Problem

Existing solutions typically separate recipe discovery from pantry management, forcing you to manually reconcile the two. This leads to:
- Overlooking ingredients you already have.
- Defaulting to repetitive meal choices.
- Experiencing mental load and frustration trying to over-optimize ingredient usage.
- Unnecessary grocery purchases and food waste.

## 🎯 Objectives

- **Save Time:** Reduce the time spent making a meal plan.
- **Save Mental Energy:** Reduce decision fatigue when deciding "what's for dinner".
- **Save Money & Food:** Reduce food waste and limit unnecessary grocery runs.
- **Eat Better:** Fewer meals eaten out due to lack of preparation.

---

## ✨ Core Features

- **📦 Pantry Inventory Tracking:** Keep track of ingredients, quantities, and units.
- **🍳 Recipe Management:** Browse, create, and manage your favorite recipes.
- **🪄 Smart Meal Suggestions:** Personalized recipe recommendations based purely on what's currently available in your pantry.
- **🛒 Intelligent Grocery Lists:** Automatically generate shopping lists based on what's missing for your planned meals.
- **🔄 Auto-Migration:** Items automatically move to your Pantry when checked off the Grocery List.
- **👩‍🍳 Cooking Mode:** Cook from a recipe at any size, then let the pantry update itself with what you used, and log the meal.
- **🍡 Tasties:** A weekly allowance of meals out you're happy to have, with each week's count on the home page and in the Meal Log. Going over is never penalized.
- **😺 The Nekonomi Cat:** A pixel-art cat your household shares and feeds by logging meals. Home cooking keeps it sporty; eating out makes it fluffier. It eats a little pixel drawing of each dish, and never runs away.
- **🐱 Meal Log:** Log what you cooked or ate out in two taps, then browse it as a list or by day, week, month and year.
- **🎁 Nekonomi Wrapped:** Your year in meals as tap-through cards: favorites, streaks, top cuisine, a title for the year, and how the cat changed.
- **📷 Add by Photo:** Snap your shelves, fridge or a grocery receipt and add everything in it to your Pantry at once, even from a computer, by scanning a QR code with your phone.

---

## 🆕 Updates

### 🎁 Nekonomi Wrapped (Issue #24)

A year in review, in the spirit of Spotify Wrapped, at `/cat/wrapped/<year>`. It's linked from `/cat` (with a picker for past years) and, from December 1 to January 31, from a card on the home page. During the year it's "so far".

- **Cards you tap through like stories:** tap the right side (or press →) for the next card and the left side (or ←) to go back, or swipe on a phone. They never move on by themselves.
- **What's in it:** totals and your home-cooked share; your top cuisine with a donut chart; your favorite home-cooked meal (its pixel drawing, with the cat eating it) and favorite meal out; the weekday you eat out most, with a bar chart; your longest home-cooking streak; your best month; how many weeks you stayed within your Tasties; and the cat's shape on January 1 next to now.
- **A title for the year**, from fixed rules: standout habits first ("Streak Master", "Creature of Habit"), then a dominant cuisine ("Ramen Royalty", "Pasta Prodigy"…), then the cat's shape ("Noodle Whisperer", "Proud Bao Parent"), then how much you cooked at home ("Home Chef" to "Takeout Connoisseur").
- It's your own meals only (the cat's journey uses the household's shared cat). A card without enough data is skipped, and a year with fewer than 10 meals says so instead. With "reduce motion" on, cards change without animation.

### 🕰️ The Cat's Past State in the Day View (Issue #26)

The Meal Log's **Day** view now shows the cat as it was at the end of that day: its shape from the household's meals in the 28 days up to then, its hunger at midnight (in your own time zone, daylight-saving days included), and how many times it was fed that day. Past days show a still snapshot; today shows the cat as it is now. Days before your household's first meal say the cat hadn't moved in yet, and future days show no cat.

### 🍝 Dish Sprites and Eating Animations (Issue #25)

The cat now eats what you ate. The first time a home-cooked meal with a name is logged (or cooked in Cooking Mode), Claude draws that dish as a tiny 16×16 pixel sprite, and the household's cat keeps it: every later "Pad Thai", "pad thai" or " PAD  THAI " reuses the same drawing.

- **Eating:** right after you log a meal on the home page, the cat eats it there; after "I made this" it eats beside the Cooking Mode summary; and `/cat` plays the meal once if it was logged in the last few minutes. With "reduce motion" on, you see a still frame instead.
- **Fallbacks:** meals out are a takeout box, unnamed home meals a generic dish, and while a new drawing is still being made the cat eats the generic dish.
- **In the log:** each meal in the List and Day views shows its sprite.
- **Limits:** drawing happens after the page responds, each dish name is sent to Claude at most once (a failed drawing isn't retried), and a household can have at most 20 drawings in any 24 hours. Opening `/cat` draws up to 3 older dishes from before this update.

### 😺 The Nekonomi Cat (Issue #21)

Every household shares one pixel-art cat (someone without a household has their own), named **Neko** until you rename it, in an orange tabby, black, grey or calico coat. It lives on the home page and, larger, at the top of `/cat`.

- **Hunger:** every meal anyone in the household logs fills its bowl. Over the next 2 days it goes Full → Content → Peckish → Hungry, and a hungry cat sits by its empty bowl and meows. Nothing bad happens; one meal makes it happy again.
- **Shape:** the share of the household's meals eaten out in the last 4 weeks sets one of five shapes: **Noodle**, **Breadstick**, **Dumpling**, **Mochi** or **Bao**. Fitter cats play with yarn; rounder cats nap. With fewer than 5 meals it stays a Dumpling.
- The art is drawn in code from simple shapes, so the body widens with its shape and every coat is a palette swap. With "reduce motion" on, it shows a still frame.
- If you join a household you share its cat; your own cat waits, name and coat kept, in case you leave.

### 🍡 Tasties, the Weekly Eating-Out Allowance (Issue #20)

Tasties are the meals out you're happy to have each week, 4 by default. The home page shows **This week: 2 of 4 Tasties used** with a row of 🍡 tokens, and every **I ate out** uses one; home-cooked meals never do. Going over just shows the real count ("5 of 4"), with no warnings and nothing blocked.

- **Change** next to the count sets your allowance (0 to 21). It starts this week; earlier weeks keep the number they had, so a lower allowance in June doesn't rewrite spring.
- Weeks run Monday to Sunday on your own calendar, using the time zone your browser reports.
- The Meal Log's List view has a header for each week with its Tasties ("Dec 21 – 27 · 2 of 4 Tasties"), and the Week view shows the same. In Household mode each member's count is listed.

### 👩‍🍳 Cooking Mode and "I Made This" (Issue #19)

Every recipe page has **👩‍🍳 Start cooking** and **✅ I made this**.

- **Start cooking** opens Cooking Mode at `/recipes/[id]/cook`: pick ½×, 1×, 2× or a custom multiplier (¼× to 10×) and every amount scales. Tap an amount to change it for this cook (optional ingredients start at 0), tap an ingredient to tick it off, and tap each numbered step as you finish it. The screen stays awake while it's open. Nothing here changes the saved recipe.
- **I made this** skips straight to the review, for logging a meal after the fact.

The review shows each ingredient's amount used next to what the household's pantry holds. Units in the same family convert automatically (g, kg, oz, lb; ml, l, tsp, tbsp, cup, fl oz), and common spellings like "cups" or "Tbsp." are understood. Where they can't convert (2 cup of flour against 1 bag), you pick **All gone**, **Some left** or **Unchanged**. Anything that runs out leaves the pantry, with an optional **Add to grocery list?**. Confirming updates the pantry, the grocery list and the meal log together, all or nothing, and shows what came out.

### 🐱 Meal Log, by Day, Week, Month and Year, with Cuisines (Issues #18, #22 and #23)

The home page has a **What did you eat?** card with **🍳 I cooked** and **🍜 I ate out**. Each takes an optional name and a date, from today back to 7 days ago. Every meal goes in the **Meal Log** on `/cat`, which the Nekonomi cat will share later (Issue #21).

The log has five views, switched from the top of the page:
- **List:** every meal, newest first, 30 at a time.
- **Day:** one day's meals. Tapping a day in any other view opens it here.
- **Week:** Monday to Sunday in seven columns (a list on phones).
- **Month:** a calendar with a 🍳 or 🍜 for each meal.
- **Year:** one square per day, GitHub-style, shaded from green (all home-cooked) through yellow (even) to red (all eaten out).

Each meal also gets a **cuisine** (Japanese, Italian, Mexican… 15 in all), which Wrapped will chart (Issue #24). Claude fills it in a moment after you log a meal, and you can change it from the dropdown next to any meal you logged (Issue #23).

Arrows move to the previous or next period, **Today** jumps back, and **Mine / Household** works in every view; the household view shows who logged each meal. You can delete only meals you logged. The view and date are in the URL, so a refresh or a bookmark keeps your place.

**How it works**
- Meals are stored in the `meals` table with `eaten_on` as a plain date (no time), indexed by user and date. Each view loads only the meals in the period it shows.
- "Today" is your own calendar date, not the server's: a small client component stores your browser's time zone in a `nekonomi-tz` cookie, and the server works out today's date from it. Without the cookie (the very first visit) it uses UTC and refreshes once the cookie is set.
- When logging, the server accepts your browser's date only within a day of its own clock, so meals can't be logged far in the future or past.
- **Cuisines:** after a named meal is saved, Next.js `after()` sends its name to Claude Haiku (`src/lib/cuisine-classifier.ts`), using structured output limited to the cuisine list, so logging never waits for it. Unnamed meals are "Unknown" without asking Claude. The name is sent as data to sort, never as instructions.
  - Each meal is sent at most once: it's claimed with a single `UPDATE … RETURNING` that sets `cuisine_checked_on`, so two requests at once can't both send it, and a failed call isn't retried (the meal just shows Unknown).
  - A household can send 100 meals a day, counted from `cuisine_checked_on`.
  - Once you pick a cuisine yourself, `cuisine_by_user` is set and Claude never changes it, even if it was still working when you picked.
  - Meals logged before cuisines existed are tagged automatically, 10 at a time, after you open `/cat`.
- The date arithmetic (weeks starting Monday, month grids, leap years, weeks that cross a year) lives in pure functions in `src/app/cat/periods.ts`, with unit tests. Database tests check that you see only your own or your household's meals, never another household's, and that only the person who logged a meal can delete it.

### 📱 Scan with Your Phone from a Computer (Issue #17)

Most computers don't have a good camera, so **Add by Photo** on a computer now has a **📱 Use your phone** button:

1. Click **Use your phone**. A QR code appears, along with a **Copy link** button and a 10-minute countdown.
2. Scan the QR code with your phone's camera. The page that opens needs no sign-in: it shows which pantry the photos will go to and opens the rear camera straight away.
3. Take up to 5 photos. After each one, the phone shows how many items it found (or asks you to try again, closer up).
4. The items appear on your computer's review screen as each photo arrives. If you're on another tab, its title changes to "(8) Items ready · Nekonomi". Tap **Done** on the phone when you're finished.
5. Review and save on the computer as usual. Nothing is added until you confirm there.

**How it works**
- The computer creates a short-lived **handoff** with a random, single-use code (128 bits), stored only as a SHA-256 hash in the `scan_handoffs` table. The code in the QR link is what lets the phone upload, instead of a sign-in.
- The phone resizes and uploads each photo just like the regular scan. The **server** calls Claude, replies to the phone with what it found, and stores only the list of items (never the photo) for the computer to collect. The phone never sees the API key.
- The computer checks for new items every 2 seconds (every 10 while the tab is hidden), rather than holding a connection open, which suits Vercel's serverless functions.
- Safety limits: codes expire after 10 minutes, work for at most 5 photos, and stop working as soon as the computer saves or cancels. Photos count toward the household's daily limit of 30. Stored items are cleared once you save or cancel.
- The button is hidden on phones and tablets, since a phone can't scan its own QR code. On a phone, just use **Scan photos**.

### 📷 Add Pantry Items by Photo (Issue #16)

Adding a whole pantry one item at a time is slow, so the Pantry page now has an **Add by Photo** section:

1. Tap **Scan photos** and take or choose up to 5 photos of your shelves, fridge, cupboard or a grocery receipt.
2. Nekonomi reads each photo and lists the food it finds, with quantities and units where it can read them. For receipts it expands abbreviations (`ORG BNLS CHKN BRST` → chicken breast) and skips non-food lines like tax, bags and cleaning supplies.
3. Check the list: edit names, quantities, units or categories, and uncheck anything you don't want. Items your household already has are flagged and left unchecked.
4. Tap **Add to pantry**. Nothing is saved until you confirm.

**How it works**
- Photos are resized in the browser (to 1,568 px on the long edge, as JPEG) before upload, so a 5 MB phone photo uploads as a few hundred KB. This keeps uploads fast on mobile data, stays under the 1 MB Server Action body limit, and roughly halves the AI cost per photo.
- The server sends each photo to the **Claude API (Claude Haiku 5.5)** using structured outputs, so the reply always matches the pantry's shape (name, quantity, unit, category). The API key stays on the server.
- Ingredient names come back as plain recipe names ("penne pasta", not "Barilla Penne Rigate 16oz") so they match recipe ingredients for meal suggestions.
- Each household can scan up to **30 photos per 24 hours** to cap API spend. Scans are counted in the `photo_scans` table; no images or results are stored.
- Cost: roughly $0.0004 per photo, or about 2,500 photos per $1 of API credit.

---

## 🛠️ Tech Stack & Architecture

Nekonomi is built as a **Mobile-first Progressive Web App (PWA)** to avoid dual codebases while perfectly supporting on-the-go grocery shopping.

- **Framework:** Next.js (React App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS
- **Database:** PostgreSQL (Neon)
- **ORM:** Drizzle ORM
- **Authentication:** NextAuth.js (Google OAuth)
- **AI (photo scanning):** Claude API via `@anthropic-ai/sdk` (Claude Haiku 5.5, vision + structured outputs)
- **Tools** AntiGravity, Claude, Gemini

### Key Architectural Decisions
- **Matching Engine:** Starts with pure rule-based SQL queries to calculate match percentage against pantry inventory (Boolean matching based on presence, ignoring fractional unit conversions for the MVP).
- **Inventory Lifecycle:** Cooking a meal does *not* auto-deplete ingredients. This prevents partial items (like a jar of mayo) from being prematurely deleted. Depletion is completely manual.
- **Data Integrity:** Accounts are required immediately via NextAuth.js to avoid painful anonymous data migrations later.

---

## 🚀 Getting Started

First, ensure you have **Node.js 22+** installed.

```bash
# Clone the repository
git clone https://github.com/KWongEE/Nekonomi.git
cd Nekonomi

# Install dependencies
npm install

# Setup your local environment variables
# Open .env.local and add your Neon DATABASE_URL
# Example: DATABASE_URL=postgresql://user:password@host/neondb
# For photo scanning, also add a Claude API key from platform.claude.com
# (server-only: never prefix it with NEXT_PUBLIC_)
# Example: ANTHROPIC_API_KEY=sk-ant-...

# Push the database schema
npx drizzle-kit push

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

### Checks and CI

```bash
npm run lint        # ESLint
npm run typecheck   # TypeScript
npm run test:unit   # tests that need no database
npm test            # every test, including *.db.test.ts (uses DATABASE_URL)
```

Database tests (`*.db.test.ts`) run the real server code against the database in `DATABASE_URL`, using throwaway `vitest-…@nekonomi.local` users that are deleted afterwards.

Every pull request and push to `main` runs **GitHub Actions CI** (`.github/workflows/ci.yml`): lint, type check and unit tests. Database tests don't run in CI yet, since CI must not use the production database. Vercel builds a preview of every pull request and deploys `main` to production. `main` is protected: changes go through a pull request, and CI and the Vercel build must pass before it can merge.
