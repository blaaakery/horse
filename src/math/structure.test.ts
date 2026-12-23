// The item lists are what MathLive 0.111 really gives for each formula,
// captured in the browser (e2e/structure.spec.ts checks the live path).
import { describe, expect, it } from "vitest";
import fixtures from "./structure.items.json";
import { buildTree, chainAt, namesOf, outerStructure, rowsOf, type ItemSource, type TreeNode } from "./structure";

function source(latex: keyof typeof fixtures): ItemSource {
  const items = fixtures[latex] as [string, number][];
  return { lastOffset: items.length - 1, getElementInfo: (k) => ({ latex: items[k]![0], depth: items[k]![1] }) };
}
const tree = (latex: keyof typeof fixtures): TreeNode => buildTree(source(latex), "eq");
const lines = (latex: keyof typeof fixtures): string[] =>
  rowsOf(tree(latex)).map((r) => `${r.prefix}${r.label} ${r.node.empty ? "empty" : r.node.latex}`.trimEnd());

const HALF = "W=\\int_{r_1}^{\\placeholder{}}\\placeholder{}\\,d\\placeholder{}";
const FULL = "W=\\int_{r_1}^{r_2}\\frac{GMm}{r^2}\\,dr+1";

describe("buildTree", () => {
  it("draws the mockup's half-empty integral", () => {
    expect(lines(HALF)).toEqual([
      "eq",
      "├─  W",
      "├─  =",
      "└─ integral",
      "   ├─ lower r_1",
      "   ├─ upper empty",
      "   ├─ body  empty",
      "   └─ d     empty",
    ]);
  });

  it("nests a fraction and a power, and keeps GMm as one leaf", () => {
    expect(lines(FULL).slice(5)).toEqual([
      "│  ├─ upper r_2",
      "│  ├─ body",
      "│  │  └─ fraction",
      "│  │     ├─ numerator   GMm",
      "│  │     └─ denominator",
      "│  │        └─  r",
      "│  │           └─ power 2",
      "│  └─ d     r",
      "├─  +",
      "└─  1",
    ]);
  });

  it("gives each integral its own d", () => {
    const out = lines("\\int_{0}^{1}\\!\\!\\int y\\,dy\\,dx");
    expect(out.filter((l) => l.includes("─ d "))).toEqual([expect.stringMatching(/d +y$/), expect.stringMatching(/d +x$/)]);
  });

  it("reads sums, limits, roots, matrices, units, vectors, logs and derivatives", () => {
    expect(lines("\\sum_{i=1}^{n}a_ix^i+b")[2]).toBe("│  ├─ lower i=1");
    // The + b isn't part of the sum.
    expect(lines("\\sum_{i=1}^{n}a_ix^i+b").slice(-2)).toEqual(["├─  +", "└─  b"]);
    expect(lines("\\lim_{x\\to0}\\frac{\\sin x}{x}").slice(1, 4)).toEqual(["└─ limit", "   ├─ variable   x", "   ├─ value      0"]);
    expect(lines("\\sqrt{x+1}+\\sqrt[3]{y}")).toContain("   ├─ index    3");
    expect(lines("\\begin{pmatrix}a & b\\\\ c & \\placeholder{}\\end{pmatrix}")[5]).toBe("   └─ a22 empty");
    expect(lines("g=9.8\\left.\\mathrm{m}/\\mathrm{s}^2\\right.").slice(-1)[0]).toBe("└─ unit \\mathrm{m}/\\mathrm{s}^2");
    expect(lines("\\vec{F}=m\\vec{a}+\\vec{\\placeholder{}}").slice(1, 4)).toEqual(["├─  \\vec{F}", "├─  =", "├─  m\\vec{a}"]);
    expect(lines("\\log_{2}8+\\log x+\\sin^2\\theta").slice(1, 4)).toEqual(["├─ log", "│  ├─ base     2", "│  └─ argument 8"]);
    expect(lines("\\frac{dy}{dx}+\\frac{\\partial f}{\\partial x}")).toContain("│  ├─ function y");
  });

  it("never throws, whatever the items say", () => {
    for (const key of Object.keys(fixtures)) expect(() => tree(key as keyof typeof fixtures)).not.toThrow();
    const junk = ["", "\\huh", "", "^2", "_{", "\\int", "d"];
    for (let depth = 0; depth < 4; depth++) {
      const s = { lastOffset: junk.length - 1, getElementInfo: (k: number) => ({ latex: junk[k], depth: (k * depth) % 3 }) };
      expect(() => buildTree(s, "eq")).not.toThrow();
    }
  });
});

describe("the caret", () => {
  const at = (p: number, latex: keyof typeof fixtures = HALF) => namesOf(chainAt(tree(latex), p, p));

  it("is named from the top down", () => {
    expect(at(7)).toEqual(["integral", "lower"]);
    expect(at(9)).toEqual(["integral", "upper"]);
    expect(at(21, FULL)).toEqual(["integral", "body", "fraction", "denominator", "power"]);
    expect(at(2)).toEqual([]);
  });

  it("is out of a structure once it's past it", () => {
    expect(at(23, FULL)).toEqual(["integral", "body"]);
    expect(at(27, FULL)).toEqual([]);
  });

  it("finds a selected part", () => {
    expect(chainAt(tree(FULL), 2, 26).slice(-1)[0]?.label).toBe("integral");
  });

  it("⌘↑ goes one structure out each time", () => {
    const t = tree(FULL);
    const first = outerStructure(t, 21, 21);
    expect(first).toEqual([18, 22]); // r²
    const second = outerStructure(t, ...first);
    expect(second).toEqual([13, 23]); // the fraction
    const third = outerStructure(t, ...second);
    expect(third).toEqual([2, 26]); // the integral
    expect(outerStructure(t, ...third)).toEqual([0, 28]);
    expect(outerStructure(t, 0, 28)).toEqual([0, 28]);
  });
});
