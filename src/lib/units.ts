// Pure unit helpers for Cooking Mode (Issue #19). Units are free text all
// over the app ("cups", "Tbsp.", "can"), so everything here first maps a unit
// to a canonical form, then converts within a family (mass or volume). Mass
// never converts to volume: that would need each ingredient's density.
// No database or React here, so it's unit-tested directly and safe to import
// from client components.

type Family = "mass" | "volume";
type KnownUnit = { canonical: string; family: Family; base: number };

// How much of the family's base unit (grams, millilitres) one unit holds.
// Volumes are US customary, which is what recipes on the web mostly use.
const KNOWN: Record<string, KnownUnit> = {
  g: { canonical: "g", family: "mass", base: 1 },
  kg: { canonical: "kg", family: "mass", base: 1000 },
  oz: { canonical: "oz", family: "mass", base: 28.349523125 },
  lb: { canonical: "lb", family: "mass", base: 453.59237 },
  ml: { canonical: "ml", family: "volume", base: 1 },
  l: { canonical: "l", family: "volume", base: 1000 },
  tsp: { canonical: "tsp", family: "volume", base: 4.92892159375 },
  tbsp: { canonical: "tbsp", family: "volume", base: 14.78676478125 },
  cup: { canonical: "cup", family: "volume", base: 236.5882365 },
  "fl oz": { canonical: "fl oz", family: "volume", base: 29.5735295625 },
};

// Spellings people actually type, after lowercasing and dropping dots.
const ALIASES: Record<string, keyof typeof KNOWN> = {
  g: "g", gr: "g", gm: "g", gms: "g", gram: "g", grams: "g", gramme: "g", grammes: "g",
  kg: "kg", kgs: "kg", kilo: "kg", kilos: "kg", kilogram: "kg", kilograms: "kg",
  oz: "oz", ozs: "oz", ounce: "oz", ounces: "oz",
  lb: "lb", lbs: "lb", pound: "lb", pounds: "lb",
  ml: "ml", mls: "ml", milliliter: "ml", milliliters: "ml", millilitre: "ml", millilitres: "ml",
  l: "l", ls: "l", liter: "l", liters: "l", litre: "l", litres: "l",
  tsp: "tsp", tsps: "tsp", teaspoon: "tsp", teaspoons: "tsp",
  tbsp: "tbsp", tbsps: "tbsp", tbs: "tbsp", tbl: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp",
  cup: "cup", cups: "cup", c: "cup",
  "fl oz": "fl oz", floz: "fl oz", "fluid ounce": "fl oz", "fluid ounces": "fl oz",
};

/** Lowercase, trim, drop dots and squash spaces: " Fl. Oz. " → "fl oz". */
function clean(unit: string): string {
  return unit.toLowerCase().replace(/\./g, " ").replace(/\s+/g, " ").trim();
}

/** Drop an English plural ending, so "cans" matches "can" and "boxes" matches "box". */
function singular(word: string): string {
  if (/(s|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 2 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/**
 * One name for a unit, so different spellings compare equal: "Cups" → "cup",
 * "Tbsp." → "tbsp", "Cans" → "can". An empty or missing unit is "" (a plain
 * count, like "3" eggs).
 */
export function canonicalUnit(unit: string | null | undefined): string {
  const cleaned = clean(unit ?? "");
  if (!cleaned) return "";
  const known = ALIASES[cleaned];
  return known ?? singular(cleaned);
}

/**
 * `amount` of `from` expressed in `to`, or null when they can't be converted
 * (different families, or two different unknown units). Identical units,
 * including two empty ones, convert 1:1.
 */
export function convertAmount(
  amount: number,
  from: string | null | undefined,
  to: string | null | undefined
): number | null {
  const a = canonicalUnit(from);
  const b = canonicalUnit(to);
  if (a === b) return amount;
  const knownA = KNOWN[a];
  const knownB = KNOWN[b];
  if (!knownA || !knownB || knownA.family !== knownB.family) return null;
  return (amount * knownA.base) / knownB.base;
}

/** Round to the 2 decimals the database keeps. */
export function roundAmount(amount: number): number {
  return Math.round(amount * 100) / 100;
}

// Fractions a cook reads more easily than decimals, for spoon and cup units.
const FRACTIONS: [number, string][] = [
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [1 / 2, "½"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
];
const FRACTION_UNITS = new Set(["cup", "tsp", "tbsp"]);

/**
 * An amount for people: "1.5", "0.33", or "1 ⅓" for cups and spoons when
 * the fractional part is close to a common fraction.
 */
export function formatAmount(amount: number, unit?: string | null): string {
  if (FRACTION_UNITS.has(canonicalUnit(unit)) && amount > 0) {
    const whole = Math.floor(amount);
    const part = amount - whole;
    if (part < 0.01) return String(whole);
    if (part > 0.99) return String(whole + 1);
    const match = FRACTIONS.find(([value]) => Math.abs(part - value) < 0.02);
    if (match) return whole > 0 ? `${whole} ${match[1]}` : match[1];
  }
  return String(roundAmount(amount));
}

/** An amount with its unit, e.g. "2 cup", "½ tsp" or just "3". */
export function formatQuantity(amount: number, unit?: string | null): string {
  const text = formatAmount(amount, unit);
  return unit?.trim() ? `${text} ${unit.trim()}` : text;
}
