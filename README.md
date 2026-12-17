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
- **📷 Add by Photo:** Snap your shelves, fridge or a grocery receipt and add everything in it to your Pantry at once.

---

## 🆕 Updates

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
