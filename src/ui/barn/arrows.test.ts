import { describe, expect, it } from "vitest";
import { nextItem, type Box } from "./arrows";

// A wide row, then three cards, then two.
const boxes: Box[] = [
  { left: 0, top: 0, width: 600, height: 40 },
  ...[0, 200, 400].map((left) => ({ left, top: 60, width: 180, height: 260 })),
  ...[0, 200].map((left) => ({ left, top: 340, width: 180, height: 260 })),
];

describe("nextItem", () => {
  it("steps left and right in reading order, stopping at the ends", () => {
    expect(nextItem(boxes, 1, "ArrowRight")).toBe(2);
    expect(nextItem(boxes, 0, "ArrowLeft")).toBe(0);
    expect(nextItem(boxes, 5, "ArrowRight")).toBe(5);
  });

  it("goes to the nearest item in the next row up or down", () => {
    expect(nextItem(boxes, 2, "ArrowDown")).toBe(5);
    expect(nextItem(boxes, 3, "ArrowDown")).toBe(5);
    expect(nextItem(boxes, 5, "ArrowUp")).toBe(2);
    expect(nextItem(boxes, 1, "ArrowUp")).toBe(0);
    expect(nextItem(boxes, 4, "ArrowDown")).toBe(4);
  });

  it("starts at the first item", () => {
    expect(nextItem(boxes, -1, "ArrowDown")).toBe(0);
    expect(nextItem([], -1, "ArrowDown")).toBe(-1);
  });
});
