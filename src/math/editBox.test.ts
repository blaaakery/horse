import { describe, expect, it } from "vitest";
import { branchAt } from "./editBox";
import type { Item } from "./slots";

// a + \frac{x^2}{y}, as MathLive's flat list: marker, a, +, [marker, x, [marker, 2], script], [marker, y], frac
const ITEMS: Item[] = [
  { latex: "", depth: 0 }, // 0
  { latex: "a", depth: 0 },
  { latex: "+", depth: 0 },
  { latex: "", depth: 1 }, // 3: numerator
  { latex: "x", depth: 1 },
  { latex: "", depth: 2 }, // 5: exponent
  { latex: "2", depth: 2 },
  { latex: "^2", depth: 1 },
  { latex: "", depth: 1 }, // 8: denominator
  { latex: "y", depth: 1 },
  { latex: "\\frac{x^2}{y}", depth: 0 }, // 10
];
const at = (p: number) => branchAt((k) => ITEMS[k], p, ITEMS.length - 1);

describe("the part of a formula the caret is in", () => {
  it("is nothing on the top level, also right after a structure", () => {
    for (const p of [0, 1, 2, 10]) expect(at(p)).toBeNull();
  });
  it("is the whole branch, from anywhere in it", () => {
    for (const p of [3, 4, 7]) expect(at(p)).toEqual({ a: 3, b: 7 });
    for (const p of [8, 9]) expect(at(p)).toEqual({ a: 8, b: 9 });
  });
  it("is the innermost one when they're nested", () => {
    for (const p of [5, 6]) expect(at(p)).toEqual({ a: 5, b: 6 });
  });
});
