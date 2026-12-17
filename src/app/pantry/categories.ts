import type { IngredientCategory } from "@/db/schema";

// Shared by the manual add form and the photo-scan review screen.
export const CATEGORIES: { value: IngredientCategory; label: string }[] = [
  { value: "produce", label: "🥦 Produce" },
  { value: "dairy", label: "🥛 Dairy" },
  { value: "meat_seafood", label: "🥩 Meat & Seafood" },
  { value: "bakery", label: "🍞 Bakery" },
  { value: "frozen", label: "🧊 Frozen" },
  { value: "dry_goods", label: "🌾 Dry Goods" },
  { value: "beverages", label: "🥤 Beverages" },
  { value: "condiments", label: "🧴 Condiments" },
  { value: "snacks", label: "🍿 Snacks" },
  { value: "other", label: "📦 Other" },
];
