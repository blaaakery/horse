import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { dedupeMathIds } from "./mathIds";
import { displayEquations, numberedEquations, refStates, refText } from "./numbering";

// Just the parts of the note's schema that matter here (the real one needs a window).
const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    displayMath: { group: "block", atom: true, attrs: { latex: { default: "" }, numbered: { default: false }, mathId: { default: null } } },
    text: {},
  },
});
const eq = (latex: string, numbered: boolean, mathId: string | null = null) =>
  schema.nodes.displayMath!.create({ latex, numbered, mathId });
const doc = (...nodes: ReturnType<typeof eq>[]) => schema.topNodeType.create(null, nodes);

describe("equation numbers", () => {
  const d = doc(eq("a", true, "a"), eq("b", false, "b"), eq("c", true, "c"));

  it("counts numbered formulas from the top", () => {
    expect(numberedEquations(d).map((e) => [e.n, e.latex])).toEqual([[1, "a"], [2, "c"]]);
    expect(displayEquations(d).map((e) => e.n)).toEqual([1, null, 2]);
  });

  it("says what a reference should show", () => {
    const look = refStates(displayEquations(d));
    expect(["a", "b", "c", "gone", null].map((t) => refText(look(t)))).toEqual(["(1)", "(?)", "(2)", "(?)", "(?)"]);
    expect([look("b").state, look("gone").state]).toEqual(["unnumbered", "missing"]);
  });
});

describe("mathId stays unique", () => {
  it("gives a pasted copy a fresh id, even pasted above the original", () => {
    for (const at of [0, 1]) {
      const state = EditorState.create({ doc: doc(eq("a", true, "k")) });
      const paste = state.tr.insert(at, eq("a", true, "k"));
      const next = paste.doc;
      const fix = EditorState.create({ doc: next }).tr;
      expect(dedupeMathIds(fix, state.doc, paste.mapping)).toBe(true);
      const ids = displayEquations(fix.doc).map((e) => e.mathId);
      expect(ids[1 - at]).toBe("k"); // the one that was already there
      expect(ids[at]).not.toBe("k");
    }
  });

  it("keeps one of a file's duplicates, and does nothing without duplicates", () => {
    const d = doc(eq("a", true, "k"), eq("b", true, "k"));
    const tr = EditorState.create({ doc: d }).tr;
    expect(dedupeMathIds(tr, d, tr.mapping)).toBe(true);
    expect(displayEquations(tr.doc)[0]!.mathId).toBe("k");
    expect(dedupeMathIds(tr, tr.doc, tr.mapping)).toBe(false);
  });
});
