// The cat's coats (Issue #21). In its own file so both the database schema and
// client components can import it without pulling in the other.
export const CAT_COATS = ["orange", "black", "grey", "calico"] as const;
export type CatCoat = (typeof CAT_COATS)[number];
