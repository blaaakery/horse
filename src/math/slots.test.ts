// Slot tracking and Tab rules from docs/MATH_INPUT.md "Structures and slots".
// The item lists below are what MathLive reports for real formulas.
import { describe, expect, it } from "vitest";
import { PLACEHOLDER, buildStructure, shiftStructure, tabMove, type Item, type Structure } from "./slots";

const items =
  (list: Record<number, Item>) =>
  (k: number): Item | undefined =>
    list[k];

// `a+\frac{□}{□}`: a(1) +(2) [marker(3) □(4)] [marker(5) □(6)] frac(7)
const FRAC = items({
  1: { latex: "a", depth: 0 },
  2: { latex: "+", depth: 0 },
  3: { latex: "", depth: 1 },
  4: { latex: PLACEHOLDER, depth: 1 },
  5: { latex: "", depth: 1 },
  6: { latex: PLACEHOLDER, depth: 1 },
  7: { latex: "\\frac{\\placeholder{}}{\\placeholder{}}", depth: 0 },
});

// `\int_{□}^{□}□\,d□`: [m(1) □(2)] [m(3) □(4)] ∫(5) □(6) \,(7) d(8) □(9)
const INT = items({
  1: { latex: "", depth: 1 },
  2: { latex: PLACEHOLDER, depth: 1 },
  3: { latex: "", depth: 1 },
  4: { latex: PLACEHOLDER, depth: 1 },
  5: { latex: "\\int", depth: 0 },
  6: { latex: PLACEHOLDER, depth: 0 },
  7: { latex: "\\,", depth: 0 },
  8: { latex: "d", depth: 0 },
  9: { latex: PLACEHOLDER, depth: 0 },
});

// `\log_{□}□`: [m(1) □(2)] log(3) □(4); slotOrder [1, 0]: argument first.
const LOG = items({
  1: { latex: "", depth: 1 },
  2: { latex: PLACEHOLDER, depth: 1 },
  3: { latex: "\\log", depth: 0 },
  4: { latex: PLACEHOLDER, depth: 0 },
});

const frac = () => buildStructure(FRAC, 2, 7, [0, 1], 0) as Structure;
const int = () => buildStructure(INT, 0, 9, [0, 1, 2, 3], 0) as Structure;
const log = () => buildStructure(LOG, 0, 4, [1, 0], 0) as Structure;

describe("reading slots from a new structure", () => {
  it("finds branch slots (from their marker) and in-line slots", () => {
    expect(frac().slots).toEqual([
      { a: 2, b: 4 },
      { a: 4, b: 6 },
    ]);
    expect(int().slots).toEqual([
      { a: 0, b: 2 },
      { a: 2, b: 4 },
      { a: 5, b: 6 },
      { a: 8, b: 9 },
    ]);
    expect(int().depths).toEqual([1, 1, 0, 0]);
  });

  it("gives up if the slot count doesn't match the command", () => {
    expect(buildStructure(FRAC, 2, 7, [0, 1, 2], 0)).toBeNull();
  });
});

describe("Tab between slots", () => {
  it("goes to the next slot, then right after the structure", () => {
    const s = frac();
    expect(tabMove([s], 4, 1, 1)).toMatchObject({ kind: "slot", slot: 1, step: 1 });
    expect(tabMove([s], 6, 1, 1)).toMatchObject({ kind: "leave", to: 7 });
  });

  it("walks an integral lower → upper → integrand → differential → out (test case 2)", () => {
    const s = int();
    expect(tabMove([s], 2, 1, 1)).toMatchObject({ slot: 1 });
    expect(tabMove([s], 4, 1, 1)).toMatchObject({ slot: 2 });
    expect(tabMove([s], 6, 0, 1)).toMatchObject({ slot: 3 });
    expect(tabMove([s], 9, 0, 1)).toMatchObject({ kind: "leave", to: 9 });
  });

  it("follows slotOrder, not screen order (log: argument, then base)", () => {
    const s = log();
    expect(tabMove([s], 4, 0, 1)).toMatchObject({ kind: "slot", slot: 0 });
    expect(tabMove([s], 2, 1, 1)).toMatchObject({ kind: "leave", to: 4 });
  });

  it("Shift-Tab goes back a slot, and from the first slot to before the structure", () => {
    const s = frac();
    expect(tabMove([s], 6, 1, -1)).toMatchObject({ kind: "slot", slot: 0 });
    expect(tabMove([s], 4, 1, -1)).toMatchObject({ kind: "leave", to: 2 });
  });

  it("leaves something nested in a slot first (x² in the integrand)", () => {
    expect(tabMove([int()], 6, 1, 1)).toEqual({ kind: "nested" });
  });

  it("leaves a / fraction or exponent we didn't insert ourselves", () => {
    expect(tabMove([], 3, 1, 1)).toEqual({ kind: "nested" });
    expect(tabMove([], 3, 0, 1)).toEqual({ kind: "none" });
  });

  it("ignores a structure once the caret is past it", () => {
    expect(tabMove([frac()], 7, 0, 1)).toEqual({ kind: "none" });
  });

  it("uses the innermost structure when they're nested", () => {
    // A fraction typed into the integrand of an integral.
    const outer = shiftStructure(int(), 6, 5); // the frac added 5 items in slot 2
    const inner = buildStructure(
      items({ 6: { latex: "", depth: 1 }, 7: { latex: PLACEHOLDER, depth: 1 }, 8: { latex: "", depth: 1 }, 9: { latex: PLACEHOLDER, depth: 1 }, 10: { latex: "\\frac", depth: 0 } }),
      5,
      10,
      [0, 1],
      0,
    ) as Structure;
    expect(tabMove([outer, inner], 7, 1, 1)).toMatchObject({ kind: "slot", structure: inner, slot: 1 });
    expect(tabMove([outer, inner], 9, 1, 1)).toMatchObject({ kind: "leave", structure: inner, to: 10 });
  });
});

describe("keeping slots in place while typing", () => {
  it("grows the slot being typed in and moves everything after it", () => {
    // Typing "xy" into the numerator: the first letter replaces the box (no
    // change in count), the second adds one item at the end of the slot.
    const s = shiftStructure(frac(), 4, 1);
    expect(s.slots).toEqual([
      { a: 2, b: 5 },
      { a: 5, b: 7 },
    ]);
    expect(s.span).toEqual({ a: 2, b: 8 });
  });

  it("grows the last in-line slot, which ends where the structure ends", () => {
    const s = shiftStructure(int(), 9, 2); // "dr" -> "dr_1" style growth
    expect(s.slots[3]).toEqual({ a: 8, b: 11 });
    expect(s.span.b).toBe(11);
    expect(tabMove([s], 11, 0, 1)).toMatchObject({ kind: "leave", to: 11 });
  });

  it("moves the whole structure when typing before it", () => {
    const s = shiftStructure(frac(), 2, 1);
    expect(s.span).toEqual({ a: 3, b: 8 });
    expect(s.slots[0]).toEqual({ a: 3, b: 5 });
  });

  it("leaves it alone when typing after it", () => {
    expect(shiftStructure(frac(), 8, 3)).toEqual(frac());
  });
});
