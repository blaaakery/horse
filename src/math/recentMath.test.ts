import { describe, expect, it } from "vitest";
import { MAX_RECENT_MATH, addToRecent } from "./recentMath";

describe("addToRecent", () => {
  it("puts the newest first, without repeats", () => {
    expect(addToRecent(["int", "theta"], "sum")).toEqual(["sum", "int", "theta"]);
    expect(addToRecent(["int", "theta", "sum"], "sum")).toEqual(["sum", "int", "theta"]);
  });

  it("keeps only the last few", () => {
    const many = Array.from({ length: MAX_RECENT_MATH }, (_, i) => `c${i}`);
    expect(addToRecent(many, "new")).toHaveLength(MAX_RECENT_MATH);
    expect(addToRecent(many, "new")[0]).toBe("new");
  });
});
