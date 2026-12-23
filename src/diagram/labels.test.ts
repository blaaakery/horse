import { describe, expect, it } from "vitest";
import { labelRuns, labelText, latexRuns, parseLabel } from "./labels";
import { diagramToSvg } from "./svg";

describe("parseLabel", () => {
  it("splits text and $formulas$", () => {
    expect(parseLabel("normal $\\vec{N}$ up")).toEqual([
      { math: false, value: "normal " },
      { math: true, value: "\\vec{N}" },
      { math: false, value: " up" },
    ]);
  });
  it("treats F_g and v^2 as math, and leaves a lone or escaped $ as text", () => {
    expect(parseLabel("F_g = v_0x^2")).toEqual([
      { math: true, value: "F_{g}" },
      { math: false, value: " = " },
      { math: true, value: "v_{0x}^{2}" },
    ]);
    expect(parseLabel("costs $5")).toEqual([{ math: false, value: "costs $5" }]);
    expect(parseLabel("\\$5 and \\$6")).toEqual([{ math: false, value: "$5 and $6" }]);
    expect(parseLabel("mg sin theta")).toEqual([{ math: false, value: "mg sin theta" }]);
  });
});

describe("LaTeX as plain Unicode", () => {
  const plain = (latex: string) =>
    latexRuns(latex)
      .map((r) => (r.shift ? `[${r.shift} ${r.text}]` : r.text))
      .join("");
  it("handles the everyday physics", () => {
    expect(plain("F_1")).toBe("F₁");
    expect(plain("\\theta")).toBe("θ");
    expect(plain("\\vec{F}")).toBe("F⃗");
    expect(plain("v^2")).toBe("v²");
    expect(plain("F_{g}")).toBe("F[sub g]");
    expect(plain("mg\\sin\\theta")).toBe("mg sin θ");
    expect(plain("\\frac{GMm}{r^2}")).toBe("GMm/r²");
    expect(plain("\\sqrt{a+b}")).toBe("√(a+b)");
    expect(plain("\\mathrm{net}\\, 30^{\\circ}")).toBe("net 30°");
  });
  it("never breaks on half-typed LaTeX", () => {
    for (const bad of ["\\frac{1}", "x^", "{{", "\\left(", "\\placeholder{}", "}"]) {
      expect(() => latexRuns(bad)).not.toThrow();
    }
  });
  it("reads a whole label", () => {
    expect(labelText("$\\vec{F}$ and F_g")).toBe("F⃗ and F_g");
    expect(labelRuns("")).toEqual([]);
  });
});

describe("diagramToSvg", () => {
  it("is standalone, in light colors, with escaped plain-text labels", () => {
    const svg = diagramToSvg({
      items: [
        { id: "r", type: "rect", x: 10, y: 10, w: 90, h: 50, label: "a<b & $\\theta$" },
        { type: "arrow", dashed: true, a: { x: 0, y: 0, glue: "r" }, b: { x: 300, y: 35 }, label: "F_g" },
      ],
    });
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="624" height="240"/);
    expect(svg).toContain("a&lt;b &amp; θ");
    expect(svg).toContain('stroke-dasharray="6 4"');
    expect(svg).toContain("<polygon");
    expect(svg).not.toContain("var(");
    expect(svg).not.toContain("foreignObject");
    expect(svg).toContain("#729FCF");
  });
  it("copes with nothing", () => {
    expect(diagramToSvg(undefined)).toContain("<svg");
  });
});
