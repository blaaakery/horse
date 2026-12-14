import { describe, expect, it } from "vitest";
import { adjacentEquation, outlineOf, sameOutline, type OutlineNode, type OutlineSource } from "./outline";

interface Fake {
  name: string;
  attrs?: Record<string, unknown>;
  text?: string;
  kids?: Fake[];
  /** For a text node: its comment, if it has one. */
  comment?: string;
}

/** A tiny stand-in for a ProseMirror document: positions count up in visit order. */
function fakeDoc(top: Fake[]): OutlineSource {
  return {
    descendants(visit) {
      let pos = 0;
      const go = (f: Fake): void => {
        const isText = f.name === "text";
        const node: OutlineNode = {
          type: { name: f.name },
          attrs: f.attrs ?? {},
          textContent: f.text ?? "",
          isText,
          text: f.text,
          marks: f.comment ? [{ type: { name: "comment" }, attrs: { text: f.comment } }] : [],
        };
        const here = pos;
        pos += isText ? (f.text ?? "").length : 1;
        if (visit(node, here) !== false) (f.kids ?? []).forEach(go);
      };
      top.forEach(go);
    },
  };
}

const h = (level: number, text: string): Fake => ({ name: "heading", attrs: { level }, text });
const para = (...kids: Fake[]): Fake => ({ name: "paragraph", kids });
const inline = (latex: string): Fake => ({ name: "inlineMath", attrs: { latex } });
const display = (latex: string): Fake => ({ name: "displayMath", attrs: { latex } });

describe("outlineOf", () => {
  it("lists headings with their level, in order", () => {
    const o = outlineOf(fakeDoc([h(1, "Orbital Mechanics"), para(), h(2, "Kepler")]));
    expect(o.headings.map((x) => [x.level, x.text])).toEqual([
      [1, "Orbital Mechanics"],
      [2, "Kepler"],
    ]);
  });

  it("skips an empty heading", () => {
    expect(outlineOf(fakeDoc([h(1, "  ")])).headings).toEqual([]);
  });

  it("finds inline and display equations, in page order", () => {
    const o = outlineOf(fakeDoc([para(inline("a^2")), display("\\int x"), para(inline("b"))]));
    expect(o.equations.map((e) => [e.latex, e.display])).toEqual([
      ["a^2", false],
      ["\\int x", true],
      ["b", false],
    ]);
  });

  it("finds equations inside lists and quotes", () => {
    const o = outlineOf(fakeDoc([{ name: "bulletList", kids: [{ name: "listItem", kids: [para(inline("x"))] }] }]));
    expect(o.equations).toHaveLength(1);
  });

  it("gives each item the position to jump to", () => {
    const o = outlineOf(fakeDoc([h(1, "A"), para(inline("x"))]));
    expect(o.headings[0].pos).toBe(0);
    expect(o.equations[0].pos).toBe(2);
  });

  it("ignores empty equations", () => {
    expect(outlineOf(fakeDoc([para(inline(""))])).equations).toEqual([]);
  });
});

describe("sameOutline", () => {
  it("is true for the same contents and false after a change", () => {
    const a = outlineOf(fakeDoc([h(1, "A"), para(inline("x"))]));
    expect(sameOutline(a, outlineOf(fakeDoc([h(1, "A"), para(inline("x"))])))).toBe(true);
    expect(sameOutline(a, outlineOf(fakeDoc([h(1, "B"), para(inline("x"))])))).toBe(false);
    expect(sameOutline(a, outlineOf(fakeDoc([h(1, "A")])))).toBe(false);
  });
});

describe("adjacentEquation", () => {
  const eqs = [
    { latex: "a", display: false, pos: 5 },
    { latex: "b", display: true, pos: 12 },
    { latex: "c", display: false, pos: 20 },
  ];
  it("finds the next and the previous equation from the caret or a selected equation", () => {
    expect(adjacentEquation(eqs, 0, 1)?.latex).toBe("a");
    expect(adjacentEquation(eqs, 5, 1)?.latex).toBe("b");
    expect(adjacentEquation(eqs, 12, -1)?.latex).toBe("a");
    expect(adjacentEquation(eqs, 15, -1)?.latex).toBe("b");
  });
  it("returns null past either end", () => {
    expect(adjacentEquation(eqs, 20, 1)).toBeNull();
    expect(adjacentEquation(eqs, 5, -1)).toBeNull();
    expect(adjacentEquation([], 0, 1)).toBeNull();
  });
});

describe("graphs and comments", () => {
  const text = (t: string, comment?: string): Fake => ({ name: "text", text: t, comment });

  it("lists graphs with their first formula", () => {
    const o = outlineOf(fakeDoc([para(), { name: "graphBlock", attrs: { expressions: [{ latex: "y=x^2" }] } }]));
    expect(o.graphs).toEqual([{ latex: "y=x^2", pos: 1 }]);
  });

  it("lists comments with the text they're on, joining pieces of one comment", () => {
    const o = outlineOf(fakeDoc([para(text("see "), text("this", "check it"), text(" part", "check it"), text(" not this"))]));
    expect(o.comments).toEqual([{ text: "check it", quote: "this part", from: 5, to: 14 }]);
  });

  it("keeps two different comments apart", () => {
    const o = outlineOf(fakeDoc([para(text("a", "one"), text("b", "two"))]));
    expect(o.comments.map((c) => c.text)).toEqual(["one", "two"]);
  });
});
