import { describe, it, expect } from "vitest";
import { hideHandoffCode, skipHandoffPages } from "./insights-privacy";

const CODE = "d-Imhko_xN9hK6mlm9JsoQ";
const event = (url: string) => ({ type: "pageview" as const, url });

describe("skipHandoffPages (Analytics)", () => {
  it("drops phone scan pages and keeps every other page", () => {
    expect(skipHandoffPages(event(`https://nekonomi.app/scan/${CODE}`))).toBeNull();
    expect(skipHandoffPages(event(`https://nekonomi.app/scan/${CODE}?x=1#y`))).toBeNull();
    for (const url of ["https://nekonomi.app/", "https://nekonomi.app/pantry", "https://nekonomi.app/scanner"]) {
      expect(skipHandoffPages(event(url))).toEqual(event(url));
    }
  });
});

describe("hideHandoffCode (Speed Insights)", () => {
  it("replaces the code, query and hash on phone scan pages", () => {
    const result = hideHandoffCode({ type: "vital", url: `https://nekonomi.app/scan/${CODE}?x=1#y` });
    expect(result).toEqual({ type: "vital", url: "https://nekonomi.app/scan/[code]" });
    expect(result.url).not.toContain(CODE);
  });

  it("leaves other pages untouched, query string included", () => {
    const other = { type: "vital", url: "https://nekonomi.app/recipes?sort=new" };
    expect(hideHandoffCode(other)).toBe(other);
  });
});
