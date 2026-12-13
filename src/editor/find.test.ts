import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { findMatches } from "./find";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "inline*" },
    text: { group: "inline" },
    math: { group: "inline", inline: true, atom: true },
  },
});
const p = (...parts: (string | "MATH")[]) =>
  schema.node("paragraph", null, parts.map((x) => (x === "MATH" ? schema.node("math") : schema.text(x))));
const doc = (...ps: ReturnType<typeof p>[]) => schema.node("doc", null, ps);

describe("findMatches", () => {
  it("finds every match with its document positions", () => {
    const d = doc(p("orbit and orbits"));
    // The paragraph's text starts at position 1.
    expect(findMatches(d, "orbit", false)).toEqual([
      { from: 1, to: 6 },
      { from: 11, to: 16 },
    ]);
  });

  it("ignores case unless asked not to", () => {
    const d = doc(p("Kepler kepler"));
    expect(findMatches(d, "kepler", false)).toHaveLength(2);
    expect(findMatches(d, "kepler", true)).toEqual([{ from: 8, to: 14 }]);
  });

  it("skips formulas, never matches across one, and stays in one paragraph", () => {
    const d = doc(p("ab", "MATH", "cd"), p("ab"));
    expect(findMatches(d, "bc", false)).toEqual([]);
    expect(findMatches(d, "ab", false)).toEqual([
      { from: 1, to: 3 },
      { from: 8, to: 10 },
    ]);
  });

  it("finds nothing for an empty search", () => {
    expect(findMatches(doc(p("x")), "", false)).toEqual([]);
  });
});
