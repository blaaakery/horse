import { describe, expect, it } from "vitest";
import { toLatexDocument } from "../io/latexExport";
import { toMarkdown } from "../io/markdownExport";

const box = { id: "b", type: "rect", x: 100, y: 60, w: 80, h: 40, label: "5% block", color: "blue", dashed: false, fill: true };
const force = { id: "f", type: "arrow", a: { x: 140, y: 100, glue: "b" }, b: { x: 140, y: 172 }, bend: 0, label: "F_g", color: "l1", dashed: true };
const curve = { id: "c", type: "curve", a: { x: 0, y: 0 }, b: { x: 30, y: 0 }, bend: 15, label: "$\\alpha$", color: "ink", dashed: false };
const doc = (items: unknown[]) => ({ type: "doc", content: [{ type: "diagramBlock", attrs: { items, height: 2, width: 624 } }] });

describe("diagrams in exports", () => {
  it("LaTeX draws them with TikZ, labels included", () => {
    const tex = toLatexDocument(doc([box, force, curve]), "t");
    expect(tex).toContain("\\usepackage{tikz}");
    expect(tex).toContain("\\usetikzlibrary{arrows.meta}");
    expect(tex).toContain("(100,60) rectangle (180,100)");
    expect(tex).toContain("5\\% block");
    expect(tex).toContain("] (140,100) -- (140,172);");
    expect(tex).toContain("dashed, -{Latex}");
    expect(tex).toContain("F_{g}");
    expect(tex).toContain("(0,0) .. controls");
    expect(tex).not.toMatch(/undefined|NaN/);
    // Every color used is defined.
    for (const [, name] of tex.matchAll(/(?:draw|fill|text)=(horse[A-Z])/g)) expect(tex).toContain(`definecolor{${name}}`);
  });

  it("an empty one leaves a comment, and no unused package", () => {
    const tex = toLatexDocument(doc([]), "t");
    expect(tex).toContain("% an empty diagram");
    expect(tex).not.toContain("tikz");
  });

  it("Markdown keeps the words", () => {
    expect(toMarkdown(doc([box, force]), "t")).toContain("diagram: 5% block, $F_{g}$");
  });
});
