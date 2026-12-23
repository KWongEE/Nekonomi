// A row of 🍡 tokens for a week's Tasties (Issue #20): used ones filled,
// unused ones a dimmed outline. Over the allowance just adds more filled
// tokens, styled the same. Decorative: the text beside it says the numbers.
import { tastieTokens } from "./tasties";

export function TastieTokens({ used, allowance, size = "md" }: { used: number; allowance: number; size?: "sm" | "md" }) {
  const tokens = tastieTokens(used, allowance);
  if (tokens.length === 0) return null;
  const box = size === "sm" ? "h-5 w-5 text-xs" : "h-7 w-7 text-base";
  return (
    <div className="flex flex-wrap gap-1.5" aria-hidden>
      {tokens.map((filled, i) => (
        <span
          key={i}
          className={`flex items-center justify-center rounded-full ${box} ${
            filled ? "bg-slate-800" : "border border-dashed border-slate-700"
          }`}
        >
          {filled ? "🍡" : ""}
        </span>
      ))}
    </div>
  );
}
