# Nekonomi Project Issues

---

## Issue #1: Initialize Next.js PWA & Drizzle Postgres Connection

### What to build
Set up the foundational mobile-first Next.js application using Tailwind CSS. Connect the application to a local/remote PostgreSQL database using Drizzle ORM. Build a basic health-check API route to confirm the database connection is passing. Configure standard PWA manifests so the app is installable on mobile devices.

### Acceptance criteria
- [ ] Next.js app is scaffolded and runs locally without errors.
- [ ] PWA manifest and icons are configured.
- [ ] Drizzle ORM is installed and successfully connects to a PostgreSQL database.
- [ ] A baseline `Users` schema is defined and migrated.

### Blocked by
None - can start immediately

---

## Issue #2: Implement NextAuth with Google OAuth

### What to build
Integrate NextAuth.js (Auth.js) into the Next.js application, locking down the primary routes so only authenticated users can access the app. Set up the Google Auth provider and ensure that logging in creates a corresponding user record in the database using the Drizzle NextAuth adapter.

### Acceptance criteria
- [ ] NextAuth.js is configured with the Google provider.
- [ ] Unauthenticated users are redirected to a login screen.
- [ ] Authenticated user sessions are correctly maintained.
- [ ] Database successfully stores and retrieves user sessions.

### Blocked by
- Issue #1

---

## Issue #3: End-to-end Pantry Add & View

### What to build
A full-stack slice allowing an authenticated user to view their personal pantry and add a new ingredient to it. This involves defining the `Ingredients` and `Pantry` Drizzle schemas, building the Next.js server actions/APIs to insert data, and creating a simple UI to list and add items.

### Acceptance criteria
- [ ] `Ingredients` and `Pantry` schemas are defined and migrated.
- [ ] UI allows a user to type an ingredient name and add it.
- [ ] The backend validates the input and links the item to the user's `user_id`.
- [ ] The UI displays a list of the user's current pantry items.

### Blocked by
- Issue #2

---

## Issue #4: Ingredient Categories and Pantry Item Deletion

### What to build
Enhance the existing pantry system to support categorization (modeling grocery store aisles like "Produce", "Dairy") via database Enums. Add functionality for users to manually delete an item from their pantry when it is depleted.

### Acceptance criteria
- [ ] `Ingredients` schema supports an aisle category Enum.
- [ ] The UI groups or filters pantry items by category.
- [ ] Each pantry item has a "Delete / Depleted" button.
- [ ] Clicking delete instantly removes the item from the database and updates the UI.

### Blocked by
- Issue #3

---

## Issue #5: Create Recipes and attach Required Ingredients

### What to build
Introduce the cookbook functionality. Define schemas for `Recipes` and the associative table `RecipeIngredients`. Build a UI slice that allows a user to create a new recipe (title, instructions, cook time) and explicitly attach required ingredients to it.

### Acceptance criteria
- [ ] `Recipes` and `RecipeIngredients` schemas are migrated.
- [ ] User can create a recipe with basic metadata.
- [ ] User can add multiple ingredients to a recipe upon creation.
- [ ] Recipe details page displays the list of required ingredients.

### Blocked by
- Issue #3

---

## Issue #6: M2M Recipe Category Tagging

### What to build
Add many-to-many metadata tagging to Recipes (e.g., "Vegan", "Spicy", "Quick"). Define the tags schema and allow users to attach and filter recipes by these tags.

### Acceptance criteria
- [ ] Tag schema and join table are migrated.
- [ ] Recipe creation/edit UI supports adding tags.
- [ ] Recipe list UI supports filtering by selected tags.

### Blocked by
- Issue #5

---

## Issue #7: Build the SQL "Availability Score" Engine and sorted UI

### What to build
The core logic engine of the application. Write the complex SQL/Drizzle query that determines an "Availability Score" by comparing the ingredients required for every recipe against the boolean presence of ingredients in the user's pantry. Display the cookbook sorted by this score.

### Acceptance criteria
- [ ] SQL query correctly calculates match percentages (e.g., 3 out of 4 ingredients owned = 75%).
- [ ] UI displays recipes sorted by the highest match percentage.
- [ ] Integration tests verify the sorting math works accurately against mock data.

### Blocked by
- Issue #5

---

## Issue #8: Generate Grocery List from missing Recipe target ingredients

### What to build
When a user selects a recipe to cook, the app should automatically parse the ingredients they *do not* have in their pantry, and push those missing elements into a new `GroceryList` table. 

### Acceptance criteria
- [ ] `GroceryList` schema is defined and migrated.
- [ ] User can click "Plan this Meal" on a recipe.
- [ ] Missing ingredients are accurately calculated and inserted into the Grocery List.
- [ ] User can view their Grocery List grouped by aisle categories.

### Blocked by
- Issue #7

---

## Issue #9: Check off Grocery items and Auto-Migrate to Pantry

### What to build
The data pipeline for grocery shopping. As the user checks items off their grocery list, those items should be securely transferred into the `Pantry` table, realizing the "one-way sync" lifecycle and preventing double data entry.

### Acceptance criteria
- [ ] Checking an item on the Grocery List updates its status to "purchased".
- [ ] Purchased items are automatically inserted or resolved in the `Pantry` table.
- [ ] Pipeline tests verify that duplicates are handled safely and data flows correctly end-to-end.

### Blocked by
- Issue #8

---

## Issue #10: Home Page Navigation Hub

### What to build
Replace the default Next.js scaffold content on the home page (`/`) with a real navigation hub linking to the app's core features: Pantry, Recipes, and Grocery List. Should feel like the front door of the app, not a framework starter template.

### Acceptance criteria
- [ ] Home page no longer shows the Next.js/Vercel boilerplate content.
- [ ] Authenticated users see clear, tappable links to Pantry, Recipes, and Grocery List.
- [ ] Layout is mobile-friendly, consistent with the app's mobile-first PWA goal.
- [ ] Visual style matches the rest of the app (dark background, amber accents).

### Blocked by
- None — all linked features (Issues #1–#9) are complete.

---

## Issue #11: Manually Add Items to Grocery List

### What to build
Let a user add an ingredient directly to their grocery list from the `/grocery` page, independent of "Plan this Meal" — for restocking, forgotten items, or anything not tied to a recipe.

### Acceptance criteria
- [ ] User can type an ingredient name (plus optional quantity/unit) and add it to the grocery list from `/grocery`.
- [ ] Adding an ingredient that's already pending on the list doesn't create a duplicate row.
- [ ] Unrecognized ingredient names are created on the fly (same get-or-create convention used everywhere else).

### Blocked by
- None

---

## Issue #12: Tag Ingredients by Store, Filter Grocery List by Store

### What to build
Add a many-to-many "store" tag on ingredients (e.g., "Asian Market", "Costco") so a user heading to a specific store can filter their grocery list down to just what's relevant there. Tags live on the ingredient (persist across future lists), editable inline from the grocery list page.

### Acceptance criteria
- [ ] `stores` schema and `ingredient_stores` join table are migrated.
- [ ] Grocery list page supports adding/removing store tags per ingredient inline.
- [ ] Grocery list page supports filtering by one or more selected store tags (OR — matches any selected store, not all).

### Blocked by
- None

---

## Issue #13: Household Creation & Joining

### What to build
Introduce a "household" concept: a group of users who will share pantry, recipes, and grocery list data. A `households` table plus a nullable `household_id` on `users`. A user with no household sees a create-or-join screen at `/household`; creating one generates a persistent, reusable invite code, and joining means entering someone else's code.

### Acceptance criteria
- [ ] `households` schema (id, name, created_by, invite_code) and `users.household_id` are migrated.
- [ ] A user with no household can create one (becomes its creator) or join one via an invite code.
- [ ] A user already in a household cannot create or join another without leaving first.

### Blocked by
- None

---

## Issue #14: Household-Scoped Data Sharing

### What to build
Every existing pantry/recipe/grocery-list query switches from "belongs to me" to "belongs to anyone in my household" (derived live from `users.household_id`, no schema changes to those tables). Writes still record the actual acting user for attribution; reads and permission checks become household-wide.

### Acceptance criteria
- [ ] Pantry, recipe, and grocery-list reads show every household member's data, not just the caller's.
- [ ] Any household member can edit/remove/tag/check-off any item, regardless of who originally added it.
- [ ] Duplicate-prevention (pantry upsert, grocery dedup, "already owned" checks in Plan-a-Meal and checkoff) considers the whole household, not just the caller.
- [ ] A user with no household keeps today's solo behavior unchanged.

### Blocked by
- Issue #13

---

## Issue #15: Household Management

### What to build
Once in a household, `/household` shows its members, the invite code, and management controls: the creator can view/regenerate the invite code and remove members; any member can leave. Add a Household card to the home page nav hub.

### Acceptance criteria
- [ ] `/household` lists current members when the user is in one.
- [ ] Household creator can view and regenerate the invite code, and remove other members.
- [ ] Any member (including the creator) can leave; if the creator leaves while others remain, they're blocked with a clear message rather than leaving the household without an admin.
- [ ] Home page links to `/household`.

### Blocked by
- Issue #13

---

## Issue #16: Add Pantry Items by Photo Scan

### What to build
Let a user add many pantry items at once by taking or uploading photos of their shelves, fridge, or a grocery receipt. The browser downsizes each photo (long edge ~1,568 px, JPEG ~0.8 quality) before upload; a server action sends the images to the Claude API (Claude Haiku 5.5, vision) and asks for structured JSON (`name`, `quantity`, `unit`, `category`). The detected items are shown on an editable review screen — nothing is saved until the user confirms. Confirmed items go through the existing get-or-create ingredient + household-scoped pantry upsert, so duplicates merge into existing rows. The API key lives only on the server (`ANTHROPIC_API_KEY`).

### Acceptance criteria
- [ ] Pantry page has a "Scan photos" entry point that accepts camera capture or file upload (JPEG/PNG/WebP/HEIC), up to 5 photos per scan.
- [ ] Photos are resized/compressed client-side before upload; the server rejects anything over the size/count limits.
- [ ] Server action calls Claude Haiku 5.5 with the images and returns a validated list of items (name, optional quantity/unit, category matching the existing category enum); malformed model output is handled gracefully.
- [ ] Review screen lists detected items with checkboxes and editable name/quantity/unit/category; items already in the household pantry are flagged and start unchecked (checking one updates its quantity/unit).
- [ ] Only confirmed items are saved, via the existing get-or-create ingredient and household-scoped pantry upsert.
- [ ] Per-household daily cap (30 photos per rolling 24 hours, tracked in a `photo_scans` table) is enforced server-side, with a clear message when hit.
- [ ] Errors (API down, out of credits, no food detected) show a friendly message and fall back to manual add.
- [ ] Works on a mobile browser and from the installed PWA.

### Blocked by
- None — pantry, categories, and household scoping (Issues #3, #4, #14) are complete.

---

## Issue #17: Scan Pantry Photos with Your Phone from the Desktop

### What to build
On a computer without a camera, let a user scan pantry photos with their phone instead. The desktop "Add by Photo" card gets a "Use your phone" option that shows a QR code. Scanning it opens a phone page (no sign-in needed) where the user takes up to 5 photos. The phone resizes and uploads each photo exactly as in Issue #16, and the server scans it right away. The phone never calls the Claude API and never sees the API key: the server makes the call, replies to the phone with what it found, and stores only the detected items (never the photo) on a short-lived `scan_handoffs` row tied to a single-use code. The desktop checks that row every ~2 seconds and adds new items to the existing review screen as each photo comes in. Nothing is saved to the pantry until the user confirms on the desktop.

The code in the QR link is the only thing that lets the phone upload, which is the point: no Google sign-in on the phone. It is limited by a 10-minute expiry, the household's daily photo limit and the desktop review step.

### Acceptance criteria

**Starting a handoff (desktop)**
- [ ] The "Use your phone" option appears only on devices without a touch screen as the main input (CSS `(pointer: coarse)` hides it), since a phone can't scan its own QR code.
- [ ] Choosing it creates a handoff and shows a QR code of the phone page's URL, drawn dark-on-light with a white margin (inside the dark card) so phone cameras read it reliably, plus a "Copy link" button for sending the link to yourself.
- [ ] Each handoff has a random, hard-to-guess code (at least 128 bits), belongs to the user who created it, expires after 10 minutes, and can't be used once the desktop has collected its results or cancelled it.
- [ ] The desktop shows the time left ("Code expires in 8:42") and, once it runs out, a "New code" button instead of a QR code that silently stops working.

**Taking photos (phone)**
- [ ] The phone page is reachable without signing in, but only with a valid, unexpired code. An expired or used code shows "This link has expired. Make a new QR code on your computer."; a code cancelled on the desktop shows "This scan was cancelled on your computer."
- [ ] The page says which pantry the photos go to ("Adding to the Smith household's pantry", or "Adding to your pantry" for a user without a household) so the user knows they scanned the right code.
- [ ] The main button opens the rear camera directly (`capture="environment"`), with a smaller "Choose from gallery" link. After each photo it shows a thumbnail, the count ("2 of 5"), and "Take another" / "Done".
- [ ] After each photo the phone shows the result from the server's reply: "Found 8 items" or "No food found. Try again, closer up."
- [ ] Leaving the page while a photo is still uploading asks for confirmation first.
- [ ] After "Done", the phone shows that the photos were sent and tells the user to finish on their computer.

**Scanning (server)**
- [ ] The phone's uploads reuse Issue #16's browser resize and scan path; photos count against the daily limit (30 per rolling 24 hours) of the household of the user who created the handoff. The Claude API is only ever called from the server.
- [ ] Photos are never stored. Only the normalized items are saved on the handoff; they're cleared once the desktop saves or cancels, and expired handoffs are deleted (whenever someone starts a new one).

**Reviewing (desktop)**
- [ ] The desktop shows progress ("Waiting for your phone…", "2 photos received") and checks for results every ~2 seconds. It slows to every ~10 seconds while the tab is hidden (so the tab title can still flag new items), checks straight away when it's visible again, and stops once the handoff expires, is cancelled or the user leaves the page.
- [ ] Items appear in the existing review screen as each photo arrives, rather than after the phone says "Done", with already-owned items flagged and unchecked. Saving goes through the existing `saveScannedItems` action.
- [ ] When new items arrive while the tab isn't being looked at, the tab title changes (e.g. "(8) Items ready · Nekonomi") and resets once the user returns.
- [ ] Cancelling on the desktop ends the handoff, so the phone can't upload any more photos.
- [ ] Errors (expired code, daily limit reached, scan failed) show friendly messages on both devices, and manual add still works.

### Out of scope
- Push notifications or a live connection between devices: checking every 2 seconds is fast enough.
- Pairing a phone permanently: each handoff is a fresh 10-minute code.

### Blocked by
- Issue #16 (Add Pantry Items by Photo Scan), complete.

---

## Issue #18: Meal Log

### What to build
The foundation for Cooking Mode, Tasties and the Nekonomi cat (Issues #19–21): a log of the meals people eat. The home page gets two buttons, **I cooked** and **I ate out**, each taking an optional meal name (e.g. "Stir fry", "Ramen") and a date. Meals are stored in a new `meals` table that the later issues add to. A new `/cat` page, where the cat will live in Issue #21, shows the meal log: your own meals by default, with a toggle to see the whole household's.

### Acceptance criteria

**Logging a meal**
- [ ] The home page has "I cooked" and "I ate out" buttons. Each opens a small form with an optional meal name and a date, defaulting to today and allowing up to 7 days back.
- [ ] Without a name, the meal is shown as "Home-cooked meal" or "Meal out".
- [ ] Dates are the user's own calendar date (taken from their browser), so a late dinner isn't logged as tomorrow.
- [ ] New `meals` table: who logged it, kind (`cooked` or `out`; Issue #19 links `cooked` meals to the recipe they came from), name, the date eaten, and when it was logged. Kinds and columns are easy to extend.

**The meal log on /cat**
- [ ] `/cat` (behind sign-in, linked from the home page) lists meals newest first, each showing its date and name.
- [ ] By default it shows the signed-in user's own meals. A "Household" toggle shows every household member's meals, each with who logged it. A user without a household sees only their own.
- [ ] A user can delete a meal they logged (e.g. a mistake), but not someone else's.
- [ ] The log loads in pages (e.g. 30 at a time, with "Show more") so it stays fast as it grows.
- [ ] Database tests cover: meals are only visible to the user and their household, other households' meals never appear, and only the person who logged a meal can delete it.

### Blocked by
- None: sign-in and households (Issues #2, #13, #14) are complete.

---

## Issue #19: Cooking Mode and "I Made This"

### What to build
Let a household mark a recipe as cooked, so the ingredients it used come out of the pantry. The recipe page gets two buttons. **Start cooking** opens Cooking Mode: the recipe's ingredients and instructions, with a multiplier (½×, 1×, 2× or a custom value) that scales every amount, and each amount editable for this cook. **I made this** skips straight to the last step, for logging a meal after the fact. Both end on a review list showing, for each ingredient, the amount used (prefilled, editable) next to what the household's pantry holds. Confirming updates the pantry, offers to add anything that ran out to the grocery list, and logs the meal in the meal log (Issue #18) as a `cooked` meal linked to the recipe. Cooking Mode never changes the saved recipe.

### Acceptance criteria

**Cooking Mode**
- [ ] The recipe page has "Start cooking" and "I made this" buttons. Cooking Mode is its own page, `/recipes/[id]/cook`; "I made this" opens it at the review step (`?step=review`).
- [ ] Cooking Mode shows the instructions and every ingredient, with amounts scaled by the chosen multiplier (½×, 1×, 2×, or a custom value from 0.25× to 10×).
- [ ] Each ingredient's amount can be changed for this cook, including to 0 for an ingredient that wasn't used. Optional ingredients start at 0.
- [ ] Nothing in Cooking Mode writes to `recipes` or `recipe_ingredients`; leaving the page discards the changes.
- [ ] Amounts show up to 2 decimals without trailing zeros, and as fractions (¼, ⅓, ½, ⅔, ¾) for cup, tsp and tbsp when close. Ingredients with no amount show without one.
- [ ] Kitchen extras: the screen stays awake while Cooking Mode is open (Wake Lock API, skipped where unsupported); tapping an ingredient strikes it through (display only); the instructions are split on line breaks into numbered steps that can be tapped as done.

**Review and pantry update**
- [ ] The review list shows each ingredient's amount used next to the household pantry's amount, or "Not in your pantry" (nothing to take out).
- [ ] Units are free text, so a pure function first maps common spellings, plurals and case to one canonical unit ("cups", "Cup" and "c" → cup; "Tbsp." and "tablespoon" → tbsp). Units it doesn't recognize match only the same text, ignoring case and a plural "s" ("Can" = "cans").
- [ ] When the units are in the same family, the amount is converted and taken out automatically: mass (g, kg, oz, lb), volume (ml, l, tsp, tbsp, cup, fl oz), and identical units (e.g. "can" and "can"). No conversion between mass and volume. The pantry keeps its own unit, rounded to 2 decimals. Conversion helpers are pure functions with unit tests.
- [ ] Using more than the pantry has stops at 0 (it ran out), with a hint on the row ("Uses more than your pantry has").
- [ ] When the units can't be converted (e.g. "2 cup" of flour against "1 bag"), or the pantry has no quantity, the row asks "All gone / Some left / Unchanged"; "Some left" takes the amount left as a number in the pantry's unit (or a number and a unit when the pantry has none). An ingredient with no amount in the recipe starts on "Unchanged".
- [ ] An ingredient that reaches 0 or "All gone" is removed from the pantry, with an "Add to grocery list?" checkbox, unchecked by default. Ticked items are added by name with no amount, and skipped if already pending on the household's grocery list.
- [ ] The review step has the date eaten, set to today (the browser's date) and editable under the meal log's date rules.
- [ ] Confirming applies every pantry change, grocery-list addition and the meal log entry (kind `cooked`, named after the recipe at the time, with new nullable columns `recipe_id` (set to null if the recipe is deleted) and `multiplier`) in a single database transaction, scoped to the household (Issue #14), using the pantry's amounts at the moment of confirming.
- [ ] Afterwards the review is replaced on the same page by a summary ("Took 2 cup flour and 3 eggs from the pantry, flour ran out"), with links to the pantry, the meal log and (if anything was added) the grocery list. Refreshing can't log the meal twice, and the pantry page reflects the changes.
- [ ] Database tests cover: amounts are taken from the household's pantry rows (not another household's), a failure part-way leaves nothing changed, and a recipe from another household can't be marked as made.

### Out of scope
- Skipping ingredients beyond setting their amount to 0, adding ingredients that aren't in the recipe, or saving this cook as a new recipe.
- A servings field on recipes: scaling is by multiplier.

### Blocked by
- Issue #18 (Meal Log), for the `meals` table.

---

## Issue #20: Tasties, the Weekly Eating-Out Allowance

### What to build
Encourage home cooking without punishing eating out. Each person gets a weekly allowance of **Tasties**: meals out they're happy to have, defaulting to 4. The home page shows "This week: 2 of 4 Tasties used", counted from their "I ate out" meals in the meal log (Issue #18). Going over the allowance just shows the count ("5 of 4"); nothing is blocked or penalized.

### Acceptance criteria
- [ ] Each user has their own Tasties allowance (default 4, adjustable from 0 to 21), changed inline on the home page: a "Change" link next to the count opens a number picker.
- [ ] Allowances keep a history in a new `tastie_allowances` table (user, the Monday of the week it takes effect, allowance; one row per user per week). A change takes effect from the current week; earlier weeks keep the allowance they had, and a second change in the same week replaces the first. A week with no row before it uses the default 4. Wrapped (Issue #24) judges each past week by its own allowance.
- [ ] Weeks run Monday to Sunday in the user's own time zone, from the browser's time-zone cookie that the meal log already uses (Issue #22). The cookie sync moves from `/cat` to the shared layout so the home page has it too. A meal counts in the week of the date it was eaten.
- [ ] The home page shows "This week: 2 of 4 Tasties used" with a row of 🍡 tokens, used ones filled and unused ones a dimmed outline. Going over shows the real count (e.g. "5 of 4") and extra filled tokens in the same neutral style, with no warning colors, lockout or penalty.
- [ ] Home-cooked meals (`cooked`) never use a Tastie.
- [ ] The meal log on `/cat` groups the List view by week, with a header per week ("Dec 21 – 27 · 2 of 4 Tasties"), and the Week view's title shows the same count. In Household mode the headers show each member's count ("Alex 2 of 4 · Blair 1 of 3").
- [ ] Unit tests cover the week boundaries (Monday start, time zones, the Sunday-to-Monday change).

### Blocked by
- Issue #18 (Meal Log).

---

## Issue #21: The Nekonomi Cat

### What to build
A pixel-art cat that the household shares and feeds by eating. It's a virtual pet that never runs away and is never punished. Every meal logged feeds it. Its **hunger** empties over about 2 days from the last meal logged; when it's empty the cat sits by its bowl and meows, and one meal makes it happy again. Its **shape** reflects the household's last 4 weeks: the more meals eaten out, the chubbier; the more cooked at home, the fitter. Chubby is cute and lazy, fit is energetic and playful, and neither is sad. The cat lives on the home page and at the top of the `/cat` page, above the meal log. Claude-drawn dish sprites and eating animations are Issue #25; the cat's past state in the Day view is Issue #26.

### Acceptance criteria

**The cat**
- [ ] A new `cats` table: one cat per household, or per user for someone without a household. Its name (default "Neko", up to 20 characters) and coat can be changed by anyone who shares it.
- [ ] Joining a household shares the household's cat. A solo user's own cat waits and comes back, with its name and coat, if they leave. Hunger and shape are always worked out live from meals, so nothing else moves.
- [ ] Four coats: orange tabby (default), black, grey and calico. The pixel art is drawn once and recolored by palette.
- [ ] Hunger is worked out from when the household's latest meal was logged (`created_on`), not the date it was eaten, so logging last night's dinner this morning still feeds the cat. Full right after, empty 48 hours later, in four steps: Full, Content, Peckish, Hungry. Empty only changes how the cat looks; nothing is lost.
- [ ] Shape comes from the household's meals eaten in the last 28 days, by the share eaten out: up to 10% Noodle, up to 25% Breadstick, up to 40% Dumpling, up to 60% Mochi, above that Bao. Fewer than 5 meals in the 28 days stays Dumpling, so one takeout doesn't change a new cat.
- [ ] Hunger and shape are pure functions with unit tests (including no meals yet, all out, all home, the 5-meal minimum, the thresholds, and the 28-day cut-off).

**Pixel art and animation**
- [ ] The cat is hand-designed pixel art in code, drawn as SVG with crisp edges, with poses for idle, playing (Noodle and Breadstick), napping (Mochi and Bao), hungry at its bowl, and eating (used by Issue #25). Its body width follows its shape.
- [ ] When it isn't hungry, it moves between idle and its shape's pose; when it's hungry, it sits by its bowl and meows.
- [ ] Hunger shows as a small pixel bowl that empties in four steps, with its word.
- [ ] Animations respect "reduce motion" settings, falling back to still frames. The cat has a text description for screen readers (e.g. "Neko, a Mochi-shaped orange tabby, napping. Content.").

**Where it lives**
- [ ] The home page shows the animated cat with its name and hunger, next to this week's Tasties (Issue #20).
- [ ] The top of `/cat` shows the cat larger, with its name and coat (editable), hunger, shape label, and the last 4 weeks' home-cooked versus eaten-out counts, above the meal log.

### Out of scope
- The cat running away, getting ill, or losing progress.
- Matching up two household members who log the same dish: each log counts.
- Dish sprites and eating animations (Issue #25); the past cat in the Day view (Issue #26).

### Blocked by
- Issue #18 (Meal Log) and Issue #20 (Tasties).

---

## Issue #22: Meal Log Views: Day, Week, Month and Year

### What to build
Make the meal log on `/cat` (Issue #18) browsable over time. A switcher moves between four views: **Day** (that day's meals as a list), **Week** (7 columns, Monday to Sunday), **Month** (a calendar grid with a small 🍳 or 🍜 dot per meal) and **Year** (a GitHub-style grid of every day, shaded by home-cooked versus eaten-out meals). Each view has previous/next arrows and a "Today" button. Tapping any day opens its **day detail**: the meals eaten that day and, once the cat exists (Issue #21), the cat's hunger and shape on that day.

### Acceptance criteria
- [ ] `/cat` has a Day / Week / Month / Year switcher, plus the existing Mine / Household toggle, which applies to every view. The chosen view and period are in the URL, so they survive a refresh and can be bookmarked.
- [ ] Each view has previous / next arrows and a "Today" button. Weeks start on Monday, and "today" is the user's own calendar date.
- [ ] Week view: 7 columns with each day's meals. Month view: a calendar grid with one 🍳 (home-cooked) or 🍜 (eaten out) dot per meal. Year view: one square per day, shaded from mostly home-cooked to mostly eaten out, with empty days left blank and a small legend.
- [ ] Tapping a day in any view opens its day detail: the date, each meal (name, who logged it in household view, delete for your own), and home versus out counts.
- [ ] Once Issue #21 is built, the day detail also shows the cat's hunger and shape on that day, worked out from the meal log with the same rules as the live cat (no stored snapshots; deleting a meal can change that day's history).
- [ ] Views load only the meals in the period shown, and stay usable on a phone (Week becomes a vertical list of days on narrow screens).
- [ ] Date-range helpers (week, month and year boundaries; leap years; weeks crossing a month or year) are pure functions with unit tests.
- [ ] All views are keyboard and screen-reader usable: each day square or dot has a label such as "Tue, Dec 15: 1 home-cooked, 1 eaten out".

### Blocked by
- Issue #18 (Meal Log). The cat's state in the day detail also needs Issue #21.

---

## Issue #23: Cuisine for Each Meal

### What to build
Give every named meal a **cuisine** (Japanese, Italian, Mexican…) so Wrapped (Issue #24) can chart what someone eats. When a meal with a name is logged, Claude (Haiku) picks the cuisine from a fixed list after the response has been sent, so logging stays instant. The cuisine shows next to the meal in the log, and anyone who logged a meal can change it. Unnamed meals are "Unknown".

### Acceptance criteria
- [ ] Meals get a `cuisine` column, one of a fixed list: Japanese, Chinese, Korean, Thai, Vietnamese, Indian, Middle Eastern, Mediterranean, Italian, French, Mexican, Latin American, American, Other, or Unknown. Empty means not yet worked out.
- [ ] Logging a named meal saves it straight away; the cuisine is filled in afterwards, using Next.js `after()`, by Claude Haiku with structured output restricted to the list. Unnamed meals are set to Unknown without calling Claude.
- [ ] If Claude fails, the meal stays saved with an empty cuisine, shown as Unknown, and the error goes to the server log only.
- [ ] The meal name is sent to Claude as data to classify, never as instructions. Calls are counted against a per-household daily limit (e.g. 100), separate from photo scans.
- [ ] The meal log shows each meal's cuisine, and the person who logged a meal can change it from a dropdown. A changed cuisine is never overwritten by Claude.
- [ ] Named meals logged before this issue are classified automatically: opening `/cat` tags up to 10 of the viewer's own unclassified meals after the page is sent, within the same daily limit, until none are left.
- [ ] Database tests cover: only the person who logged a meal can change its cuisine, and invalid cuisines are rejected. Claude is faked in tests.

### Blocked by
- Issue #18 (Meal Log).

---

## Issue #24: Nekonomi Wrapped

### What to build
A playful year-in-review, in the spirit of Spotify Wrapped. Each person can open their **Wrapped** for any year at any time: during the year it's "your year so far", and after it ends it's final. It's a series of full-screen cards you tap through like stories, built from their meal log, ending with a summary card. Past years stay viewable. Statistics are worked out fresh each time it's opened (nothing is stored), so a deleted or edited meal is reflected.

### Acceptance criteria

**Access**
- [ ] `/cat/wrapped/<year>` shows the signed-in user's own Wrapped for that year. During the year it's labeled "so far". The year is the meals' eaten date; "this year" is in the viewer's time zone (the time-zone cookie).
- [ ] `/cat` has a "Your 2026 Wrapped" link near the cat, plus a small year picker listing every year from the year of the user's first logged meal up to this year. Future years aren't linked; any other year in the URL shows a friendly "Nothing here" card.
- [ ] The home page shows a highlighted "Your 2026 Wrapped is here" card from December 1 to January 31, for the year that's ending or just ended.
- [ ] Wrapped is personal: only the signed-in user's own meals, except the cat's journey, which is the household's shared cat.
- [ ] A year with fewer than 10 logged meals shows a friendly "Not enough meals yet" card instead of thin statistics.

**Moving through the cards**
- [ ] Stories style: progress bars across the top; tap the right side for the next card and the left side for the previous one; swipe on a phone; arrow keys on a computer. Cards never advance on their own.
- [ ] Animations respect "reduce motion": cards change without movement and the cat shows a still frame.

**Cards** (each skipped when there isn't enough data for it; ties go to the earlier one: the earliest month or weekday, or the name first logged)
- [ ] **Totals:** meals logged, home-cooked versus eaten out, and the share cooked at home.
- [ ] **Top cuisine** (Issue #23), with a hand-drawn SVG donut chart of all cuisines and a labeled legend; Unknown is left out. Needs 5+ meals with a known cuisine.
- [ ] **Favorite home-cooked meal:** the most-logged name (case and spacing ignored), with how many times, shown with its dish sprite (Issue #25) large, and the cat eating it. Needs a name logged 2+ times.
- [ ] **Favorite meal out:** the same for meals out, shown with the takeout box. Needs a name logged 2+ times.
- [ ] **When you eat out:** the weekday you ate out most ("You mostly ate out on Saturdays"), with a hand-drawn SVG bar chart of all seven days. Needs 5+ meals out.
- [ ] **Longest home-cooking streak:** the most consecutive days with at least one home-cooked meal. Needs 2+ days.
- [ ] **Best month:** the month with the highest share of home cooking, among months with 5+ meals.
- [ ] **Tasties** (Issue #20): how many weeks you stayed within your allowance, out of the finished Monday-to-Sunday weeks that start in that year (from the week of the year's first logged meal, since before that there was nothing to keep track of), each judged by its own allowance. The week in progress isn't judged yet; a week starting Dec 28 belongs to that year.
- [ ] **The cat's journey** (Issues #21, #26): two cats side by side, its shape on January 1 (or the day of the household's first meal, if later) and at the end of the year (or today), with shape names and a friendly caption such as "Neko went from Noodle to Mochi. Worth it." Uses the cat's current name and coat.
- [ ] **A title** for the year from a fixed list, chosen by plain rules in this order:
  1. **Habit titles** win first: a 30+ day home-cooking streak is "Streak Master"; one dish logged 20+ times is "Creature of Habit".
  2. **Cuisine titles** when one cuisine is 30%+ of meals with a known cuisine: Japanese "Ramen Royalty", Chinese "Dumpling Dynasty", Korean "Kimchi Captain", Thai "Pad Thai Pro", Vietnamese "Pho Fanatic", Indian "Curry Connoisseur", Middle Eastern "Falafel Fan", Mediterranean "Olive Oil Oracle", Italian "Pasta Prodigy", French "Croissant Count", Mexican "Taco Titan", Latin American "Empanada Enthusiast", American "Burger Baron". (Other and Unknown have no title.)
  3. **Cat titles** when the cat ends the year at an extreme shape: Noodle "Noodle Whisperer", Bao "Proud Bao Parent".
  4. **Home-cooking titles** otherwise, by home-cooked share: 80%+ "Home Chef", 60%+ "Kitchen Regular", 40%+ "Balanced Eater", 20%+ "Out-and-About", below that "Takeout Connoisseur".
- [ ] **Summary card:** the title large at the top, the favorite dish's sprite and the cat, then four headline stats: meals logged, % home-cooked, top cuisine, longest streak (a stat whose card was skipped is left out). Fits a phone screen without scrolling.

**Quality**
- [ ] All statistics and the title are pure functions over a list of meals (plus allowances and dates), with unit tests: ties, empty years, leap years, unnamed meals, year boundaries, and each minimum.
- [ ] Charts are plain SVG in our own code (no chart library), with the numbers also given as text for screen readers.
- [ ] Database tests for the server data: only the user's own meals, the household's cat, the year range.

### Out of scope
- Sharing Wrapped as an image or link outside Nekonomi (a possible follow-up).
- A combined household Wrapped.
- Titles or captions written by Claude.
- Cards that advance on their own.

### Blocked by
- Issues #18, #20, #21, #23, #25 and #26 (all merged).
---

## Issue #25: Dish Sprites and Eating Animations

### What to build
Make feeding the cat visible. Claude draws a 16×16 pixel sprite of each dish the household cooks, once, and the cat eats that sprite whenever the dish is logged. Recipes made in Cooking Mode (Issue #19) and named "I cooked" meals both get drawings; unnamed home meals get a generic dish, and meals out a takeout box. Each meal in the log shows the sprite the cat ate.

### Acceptance criteria
- [ ] Claude (Haiku, structured output) draws a 16×16 sprite from the dish's name, with at most 16 colors. The result is validated (16 rows of 16, colors as hex) and stored per cat (Issue #21), keyed by the dish name with case and spacing ignored, so a recipe and a quick meal of the same name share one drawing, and it's reused for every later meal of that name.
- [ ] Drawing runs after the response is sent (Next.js `after()`), so logging never waits. The meal is saved and the cat fed even if drawing fails; then the generic dish is used.
- [ ] Each name is sent to Claude at most once: a failed or invalid drawing isn't retried, and there's no redraw. Up to 20 drawings per household per rolling 24 hours. Names are sent as data with an instruction that they're never instructions.
- [ ] Meals logged before this issue get drawings a few at a time when `/cat` is opened, after the page is sent, within the daily limit (like the cuisine backfill, Issue #23).
- [ ] Unnamed "I cooked" meals use a hand-drawn generic dish sprite, and meals out a takeout box.
- [ ] The cat plays its eating pose with the sprite: on the home page right after logging a meal, next to Cooking Mode's summary after confirming, and once at the top of `/cat` when the last meal was logged in the past few minutes. While a drawing is still being made, it eats the generic dish.
- [ ] Each meal in the meal log (List and Day views) shows the sprite the cat ate.
- [ ] Unit tests for validation; database tests with Claude faked for the cache, the one-attempt rule, the daily limit and the backfill.

### Out of scope
- Redrawing or editing a sprite.

### Blocked by
- Issue #21 (The Nekonomi Cat).

---

## Issue #26: The Cat's Past State in the Day View

### What to build
Show, in the meal log's Day view (Issue #22), how the cat looked at the end of that day: its shape from the 28 days before, and its hunger at midnight, with the sprites of what it ate that day.

### Acceptance criteria
- [ ] The Day view shows the cat as it was at the end of that day, in the viewer's time zone: shape from the household's meals in the 28 days up to that day, hunger from the latest meal logged before midnight, and a line like "Fed 3 times".
- [ ] It uses the same pure hunger and shape functions as the live cat (Issue #21), given a point in time, with unit tests for past days.
- [ ] Days before the household's first meal show a friendly empty state instead of a cat.
- [ ] Future days show no cat.

### Out of scope
- Past names or coats: the cat is shown with its current name and coat.

### Blocked by
- Issue #21 (The Nekonomi Cat) and Issue #25 (sprites in the log).

