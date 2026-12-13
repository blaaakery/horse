import { describe, expect, it } from "vitest";
import { arrowX } from "./vectorArrow";

describe("arrowX", () => {
  it("puts the arrow's middle over the middle of the base", () => {
    // Arrow element at 110; base 100..110 (middle 105) -> 5px to its left.
    expect(arrowX(110, 100, 10)).toBe(-5);
  });

  it("works over a wide base like 34 or AB", () => {
    // Arrow element at 200; base 190..206 (middle 198).
    expect(arrowX(200, 190, 16)).toBe(-2);
  });
});
