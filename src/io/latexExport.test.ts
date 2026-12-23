import { describe, expect, it } from "vitest";
import type { JSONContent } from "@tiptap/core";
import spec from "../../spec/commands.json";
import { PNG_URL, SAMPLE, node } from "./exportSample";
import { escapeLatex, latexMath, toLatexDocument } from "./latexExport";

const doc = (...content: JSONContent[]): JSONContent => ({ type: "doc", content });
const p = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const t = (text: string, ...marks: string[]): JSONContent => ({ type: "text", text, marks: marks.map((type) => ({ type })) });
const body = (d: JSONContent) => {
  const tex = toLatexDocument(d, "Note");
  return tex.slice(tex.indexOf("\\maketitle") + "\\maketitle".length, tex.indexOf("\\end{document}")).trim();
};

describe("LaTeX export", () => {
  it("escapes the characters LaTeX treats specially", () => {
    expect(escapeLatex("50% of $5 & #1_a^b {x} ~ \\")).toBe(
      "50\\% of \\$5 \\& \\#1\\_a\\textasciicircum{}b \\{x\\} \\textasciitilde{} \\textbackslash{}",
    );
  });

  it("writes formulas as they are, inline and display", () => {
    const d = doc(
      p(t("Energy "), { type: "inlineMath", attrs: { latex: "E=mc^2" } }),
      { type: "displayMath", attrs: { latex: "\\int_0^1 x\\,dx", numbered: false } },
      { type: "displayMath", attrs: { latex: "F=ma", numbered: true } },
    );
    expect(body(d)).toBe("Energy $E=mc^2$\n\n\\[\n\\int_0^1 x\\,dx\n\\]\n\n\\begin{equation}\nF=ma\n\\end{equation}");
  });

  it("turns headings, marks, lists and links into LaTeX", () => {
    const d = doc(
      { type: "heading", attrs: { level: 2 }, content: [t("Orbits")] },
      p(t("bold", "bold"), t(" and "), t("both", "bold", "italic")),
      { type: "bulletList", content: [{ type: "listItem", content: [p(t("one"))] }, { type: "listItem", content: [p(t("two"))] }] },
      p({ type: "text", text: "site", marks: [{ type: "link", attrs: { href: "https://x.org/a%20b" } }] }),
    );
    expect(body(d)).toBe(
      "\\subsection*{Orbits}\n\n\\textbf{bold} and \\emph{\\textbf{both}}\n\n\\begin{itemize}\n  \\item one\n  \\item two\n\\end{itemize}\n\n\\href{https://x.org/a\\%20b}{site}",
    );
  });

  it("makes a tabular for a table, with header cells in bold", () => {
    const cell = (type: string, text: string): JSONContent => ({ type, content: [p(t(text))] });
    const d = doc({
      type: "table",
      content: [
        { type: "tableRow", content: [cell("tableHeader", "x"), cell("tableHeader", "y")] },
        { type: "tableRow", content: [cell("tableCell", "1"), cell("tableCell", "2")] },
      ],
    });
    expect(body(d)).toBe("\\begin{tabular}{|l|l|}\n\\hline\n\\textbf{x} & \\textbf{y} \\\\ \\hline\n1 & 2 \\\\ \\hline\n\\end{tabular}");
  });

  it("is a complete document with the title, and skips empty paragraphs", () => {
    const tex = toLatexDocument(doc(p(), p(t("hi"))), "My_Note");
    expect(tex).toContain("\\documentclass[12pt]{article}");
    expect(tex).toContain("\\title{My\\_Note}");
    expect(tex).toContain("\\maketitle\n\nhi\n\n\\end{document}");
  });

  it("numbers equations with labels, and references them", () => {
    const tex = toLatexDocument(SAMPLE, "Kepler");
    expect(tex).toContain("\\begin{equation}\n\\label{eq:third}\nT^2=\\frac{4\\pi^2}{GM}a^3\n\\end{equation}");
    expect(tex).toContain("See \\eqref{eq:third}.");
    expect(body(doc(p(node("equationRef", { target: "gone" }))))).toBe("(?)");
  });

  it("writes page breaks, checklists, diagrams and graphs", () => {
    const tex = toLatexDocument(SAMPLE, "Kepler");
    expect(tex).toContain("\\newpage");
    expect(tex).toContain("\\item[$\\boxtimes$] done\n  \\item[$\\square$] to do");
    expect(tex).toContain("% an empty diagram");
    expect(tex).toContain("[graph of $T^2=\\frac{4\\pi^2}{GM}a^3$]");
    expect(tex).toContain("[picture: dot]");
    expect(tex).not.toContain(PNG_URL);
    // The merged cell leaves its place empty in the row below.
    expect(tex).toContain("Earth & \\multicolumn{2}{|l|}{1} \\\\ \\hline\n & 1.0 & yr \\\\ \\hline");
  });

  it("drops empty slots and empty formulas", () => {
    expect(latexMath("\\int_{\\placeholder{}}^{\\placeholder{}}x\\,d\\placeholder{}")).toBe("\\int  x\\,d{}");
    expect(latexMath("\\frac{\\placeholder{}}{2}")).toBe("\\frac{}{2}");
    expect(body(doc(p(t("a"), node("inlineMath", { latex: "\\placeholder{}" }))))).toBe("a");
  });

  it("turns typed symbols into commands pdflatex knows", () => {
    expect(escapeLatex("α ≤ 5°")).toBe("\\ensuremath{\\alpha} \\ensuremath{\\le} 5\\ensuremath{{}^{\\circ}}");
    expect(latexMath("π→\\differentialD x")).toBe("\\pi{}\\rightarrow{}d x");
    expect(body(doc(node("displayMath", { latex: "a&=b\\\\c&=d" })))).toContain("\\begin{aligned}");
  });

  it("uses only commands that come with LaTeX, amsmath and amssymb", () => {
    const known = new Set(
      ("int iint oint sum prod lim to sqrt frac partial left right mathrm vec hat bar begin end log infty circ pm approx nabla odot times div ne le ge equiv sim propto " +
        "perp mid parallel angle triangle forall exists neg Rightarrow Leftrightarrow therefore because in notin subset subseteq supset cup cap emptyset mathbb rightarrow leftarrow " +
        "uparrow downarrow mapsto hbar ell cdots ldots dot ddot lfloor rfloor lceil rceil lVert rVert binom cdot").split(" "),
    );
    const latex = [...spec.commands.map((c) => c.latex.replace(/#\d/g, "x")), ...Object.values(spec.replacements)].join(" ");
    for (const [, name] of latex.matchAll(/(?<!\\)\\([a-zA-Z]+)/g)) expect(known, name).toContain(name);
  });
});
