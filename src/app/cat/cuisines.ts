// The cuisines a meal can have (Issue #23). Pure, so client components and
// tests can import it. Wrapped's pie chart (Issue #24) groups meals by these.
export const CUISINES = [
  "Japanese",
  "Chinese",
  "Korean",
  "Thai",
  "Vietnamese",
  "Indian",
  "Middle Eastern",
  "Mediterranean",
  "Italian",
  "French",
  "Mexican",
  "Latin American",
  "American",
  "Other",
  "Unknown",
] as const;

export type Cuisine = (typeof CUISINES)[number];

export function isCuisine(value: unknown): value is Cuisine {
  return typeof value === "string" && (CUISINES as readonly string[]).includes(value);
}
