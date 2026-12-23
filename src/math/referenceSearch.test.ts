import { describe, expect, it } from "vitest";
import { endsReference, referenceItems, startsReference } from "./referenceSearch";

const eqs = [
  { pos: 0, latex: "F=ma", mathId: null, n: null },
  { pos: 1, latex: "T^2=a^3", mathId: null, n: 1 },
  { pos: 2, latex: "\\int_0^1 x", mathId: null, n: 2 },
  { pos: 3, latex: "", mathId: null, n: null },
];
const found = (q: string) => referenceItems(eqs, q).map((e) => e.pos);

describe("the @ list", () => {
  it("opens at the start of a word, not in an email address", () => {
    expect(["", "see ", "(", "a\n"].map(startsReference)).toEqual([true, true, true, true]);
    expect(["me", "x2", "@", "a.", "\ufffc"].map(startsReference)).toEqual([false, false, false, false, false]);
  });

  it("closes on a space", () => {
    expect(endsReference("int")).toBe(false);
    expect(endsReference("a b")).toBe(true);
  });

  it("lists numbered ones first and leaves out empty ones", () => {
    expect(found("")).toEqual([1, 2, 0]);
  });

  it("filters by number, LaTeX and command word", () => {
    expect(found("2")).toEqual([2, 1]); // (2), then the one with a 2 written in it
    expect(found("(1)")).toEqual([1, 2]);
    expect(found("ma")).toEqual([0]);
    expect(found("integral")).toEqual([2]);
    expect(found("zzz")).toEqual([]);
  });
});
