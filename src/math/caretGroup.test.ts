import { describe, expect, it } from "vitest";
import { enclosingStructure } from "./caretGroup";

// A made-up formula's depths: y = \vec{v} + 1, where v (depth 1) comes before the \vec item (depth 0).
//   1:y 2:= 3:first-of-slot 4:v 5:\vec 6:+ 7:1
const depths = [0, 0, 0, 1, 1, 0, 0, 0];
const info = (k: number) => ({ depth: depths[k] ?? 0 });

describe("enclosingStructure", () => {
  it("finds the structure the caret is typing in", () => {
    expect(enclosingStructure(4, 7, info)).toBe(5); // after v, inside \vec
    expect(enclosingStructure(3, 7, info)).toBe(5); // at the very start of the slot
  });

  it("is null at the top level (before the structure or after leaving it)", () => {
    expect(enclosingStructure(2, 7, info)).toBeNull();
    expect(enclosingStructure(5, 7, info)).toBeNull();
    expect(enclosingStructure(0, 7, info)).toBeNull();
  });

  it("finds the innermost one when structures are nested", () => {
    // \sqrt{\frac{a}{b}}: 1:first 2:a 3:first 4:b 5:\frac 6:\sqrt (depths 2,2,2,2,1,0)
    const nested = [0, 2, 2, 2, 2, 1, 0];
    const at = (k: number) => ({ depth: nested[k] ?? 0 });
    expect(enclosingStructure(2, 6, at)).toBe(5); // in the fraction
  });
});
