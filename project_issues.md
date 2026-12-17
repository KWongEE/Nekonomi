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
