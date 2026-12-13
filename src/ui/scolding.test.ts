import { describe, expect, it } from "vitest";
import { CHARGES, CLOSERS, OPENERS, scold } from "./scolding";

describe("scold", () => {
  it("is an opener, a charge and a closer, in that order", () => {
    expect(scold(() => 0)).toBe(`${OPENERS[0]} ${CHARGES[0]} ${CLOSERS[0]}`);
  });

  it("never runs off the end of a list, even if rand() gives 1", () => {
    expect(scold(() => 1)).toBe(`${OPENERS[OPENERS.length - 1]} ${CHARGES[CHARGES.length - 1]} ${CLOSERS[CLOSERS.length - 1]}`);
  });

  it("varies: many random tellings-off aren't all the same", () => {
    const seen = new Set(Array.from({ length: 30 }, () => scold()));
    expect(seen.size).toBeGreaterThan(1);
  });
});
