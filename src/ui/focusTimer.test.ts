import { describe, expect, it } from "vitest";
import { formatLeft, sessionWords } from "./focusTimer";

describe("focus timer", () => {
  it("shows minutes and seconds left, rounding up", () => {
    expect(formatLeft(18 * 60_000)).toBe("18:00");
    expect(formatLeft(61_000)).toBe("1:01");
    expect(formatLeft(500)).toBe("0:01");
    expect(formatLeft(0)).toBe("0:00");
    expect(formatLeft(-5000)).toBe("0:00");
  });

  it("counts session words from the start, never below zero", () => {
    expect(sessionWords(412, 248)).toBe(164);
    expect(sessionWords(200, 248)).toBe(0);
  });
});
