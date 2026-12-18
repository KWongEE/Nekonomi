import { describe, it, expect } from "vitest";
import {
  addItemsToReviewRows,
  formatTimeLeft,
  mergeScannedItems,
  normalizeScannedItem,
  sniffImageType,
} from "./scan";

describe("sniffImageType", () => {
  it("recognizes JPEG, PNG and WebP by their magic bytes", () => {
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(
      sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ).toBe("image/png");
    const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
    expect(sniffImageType(webp)).toBe("image/webp");
  });

  it("rejects anything else, whatever the file claims to be", () => {
    expect(sniffImageType(new TextEncoder().encode("<svg xmlns="))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("GIF89a"))).toBeNull();
    expect(sniffImageType(new Uint8Array([]))).toBeNull();
  });
});

describe("normalizeScannedItem", () => {
  it("lowercases and tidies the name, unit and quantity", () => {
    expect(
      normalizeScannedItem({ name: "  Olive   Oil ", quantity: "2.456", unit: " Bottle ", category: "condiments" })
    ).toEqual({ name: "olive oil", quantity: 2.46, unit: "bottle", category: "condiments" });
  });

  it("drops items with no usable name", () => {
    expect(normalizeScannedItem({ name: "   " })).toBeNull();
    expect(normalizeScannedItem({ name: 42 })).toBeNull();
    expect(normalizeScannedItem({ name: "x".repeat(101) })).toBeNull();
  });

  it("treats missing, zero, negative or non-numeric quantities as unknown", () => {
    for (const quantity of [null, "", 0, -3, "abc", Infinity, 0.001, 100_000_000, "1e15"]) {
      expect(normalizeScannedItem({ name: "rice", quantity })?.quantity).toBeNull();
    }
  });

  it("falls back to 'other' for an unknown category", () => {
    expect(normalizeScannedItem({ name: "rice", category: "weapons" })?.category).toBe("other");
  });
});

describe("mergeScannedItems", () => {
  it("adds up quantities of the same item and unit across photos", () => {
    const merged = mergeScannedItems([
      [{ name: "chickpeas", quantity: 2, unit: "can", category: "dry_goods" }],
      [
        { name: "chickpeas", quantity: 1, unit: "can", category: "dry_goods" },
        { name: "eggs", quantity: 12, unit: "egg", category: "dairy" },
      ],
    ]);
    expect(merged).toEqual([
      { name: "chickpeas", quantity: 3, unit: "can", category: "dry_goods" },
      { name: "eggs", quantity: 12, unit: "egg", category: "dairy" },
    ]);
  });

  it("keeps the first entry when units differ or a quantity is unknown", () => {
    const merged = mergeScannedItems([
      [{ name: "rice", quantity: 2, unit: "lb", category: "dry_goods" }],
      [{ name: "rice", quantity: 1, unit: "bag", category: "dry_goods" }],
      [{ name: "rice", quantity: null, unit: "lb", category: "dry_goods" }],
    ]);
    expect(merged).toEqual([{ name: "rice", quantity: 2, unit: "lb", category: "dry_goods" }]);
  });

  it("does not modify the input lists", () => {
    const first = { name: "milk", quantity: 1, unit: "gallon", category: "dairy" as const };
    mergeScannedItems([[first], [{ ...first }]]);
    expect(first.quantity).toBe(1);
  });
});

describe("addItemsToReviewRows", () => {
  const owned = new Set(["milk"]);

  it("adds new items, leaving ones the household owns unchecked", () => {
    const rows = addItemsToReviewRows(
      [],
      [
        { name: "eggs", quantity: 12, unit: "egg", category: "dairy" },
        { name: "milk", quantity: null, unit: null, category: "dairy" },
      ],
      owned
    );
    expect(rows).toEqual([
      { key: 0, checked: true, alreadyHave: false, name: "eggs", quantity: "12", unit: "egg", category: "dairy" },
      { key: 1, checked: false, alreadyHave: true, name: "milk", quantity: "", unit: "", category: "dairy" },
    ]);
  });

  it("adds quantities to a listed item with the same unit, and keeps the user's edits", () => {
    const first = addItemsToReviewRows(
      [],
      [{ name: "chickpeas", quantity: 2, unit: "can", category: "dry_goods" }],
      owned
    );
    first[0].checked = false; // the user unchecked it
    const second = addItemsToReviewRows(
      first,
      [
        { name: "chickpeas", quantity: 1, unit: "can", category: "dry_goods" },
        { name: "chickpeas", quantity: 5, unit: "lb", category: "dry_goods" },
        { name: "rice", quantity: null, unit: null, category: "dry_goods" },
      ],
      owned
    );
    expect(second.map((r) => [r.key, r.name, r.quantity, r.unit, r.checked])).toEqual([
      [0, "chickpeas", "3", "can", false],
      [1, "rice", "", "", true],
    ]);
    expect(first[0].quantity).toBe("2"); // the original rows aren't changed
  });
});

describe("formatTimeLeft", () => {
  it("shows minutes and seconds, rounding up and never going negative", () => {
    expect(formatTimeLeft(522_000)).toBe("8:42");
    expect(formatTimeLeft(600_000)).toBe("10:00");
    expect(formatTimeLeft(59_001)).toBe("1:00");
    expect(formatTimeLeft(1)).toBe("0:01");
    expect(formatTimeLeft(-5_000)).toBe("0:00");
  });
});
