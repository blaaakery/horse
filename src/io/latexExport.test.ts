import { describe, expect, it } from "vitest";
import type { JSONContent } from "@tiptap/core";
import { escapeLatex, toLatexDocument } from "./latexExport";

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
});
