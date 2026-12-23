import { describe, expect, it } from "vitest";
import { PNG_URL, SAMPLE, node, p, text } from "./exportSample";
import { IMAGE_LIMIT, toMarkdown } from "./markdownExport";

const md = (...content: Parameters<typeof p>) => toMarkdown({ type: "doc", content }, "Note");

describe("Markdown export", () => {
  it("writes the sample note", () => {
    expect(toMarkdown(SAMPLE, "Kepler")).toBe(
      [
        "# Kepler's laws",
        "Planets move in **ellipses** with <!-- comment: with the Sun at one focus --> $e<1$. See (1).",
        "## Third law",
        "$$\nT^2=\\frac{4\\pi^2}{GM}a^3 \\tag{1}\n$$",
        "$$\n\\int_0^{\\infty}e^{-x}\\,dx=1\n$$",
        "$$\n\\begin{pmatrix}a & b\\\\ c & d\\end{pmatrix}\\binom{n}{k}\\sum_{n=1} \\sqrt[3]{\\vec{v}} \\tag{2}\n$$",
        "### Marks",
        '*italic* <u>under</u> ~~struck~~ H<sub>2</sub>O x<sup>2</sup> big red <mark>marked</mark> [site](https://example.org/a%20b?x=1&y=2)\\\nnext\tline \\<&>',
        "centred",
        "- one\n  3. three\n- $x^2$",
        "1. again from one",
        "- [x] done\n- [ ] to do",
        "> Quoted\n>\n> - quoted item",
        "| planet | a \\| AU | T |\n| --- | --- | --- |\n| Earth | 1 |  |\n|  | 1.0 | yr |",
        "---",
        '<div style="page-break-after: always;"></div>',
        "*\\[graph: $T^2=\\frac{4\\pi^2}{GM}a^3$\\]*",
        "*\\[diagram\\]*",
        `![dot](${PNG_URL})`,
      ].join("\n\n") + "\n",
    );
  });

  it("escapes text that would otherwise turn into Markdown", () => {
    expect(md(p(text("# not a heading")))).toBe("\\# not a heading\n");
    expect(md(p(text("1. not a list")))).toBe("1\\. not a list\n");
    expect(md(p(text("- *a* [b] $5 `c`")))).toBe("\\- \\*a\\* \\[b\\] \\$5 \\`c\\`\n");
  });

  it("keeps spaces outside the marks and nests marks that overlap", () => {
    expect(md(p(text("a "), text("bold ", "bold"), text("both", "bold", "italic"), text(" end")))).toBe("a **bold *both*** end\n");
  });

  it("puts a display formula in a table on one line", () => {
    const cell = node("tableCell", {}, [node("displayMath", { latex: "\\left|R\\right|", numbered: false })]);
    expect(md(node("table", {}, [node("tableRow", {}, [cell])]))).toContain("| $\\displaystyle \\left\\vert{}R\\right\\vert{}$ |");
  });
  it("keeps a bar in a formula from splitting a table", () => {
    const cell = node("tableCell", {}, [p(node("inlineMath", { latex: "\\left|x\\right|" }))]);
    expect(md(node("table", {}, [node("tableRow", {}, [cell])]))).toContain("| $\\left\\vert{}x\\right\\vert{}$ |");
  });

  it("names a picture that is too big, and drops empty formulas and slots", () => {
    expect(md(node("image", { src: `data:image/png;base64,${"A".repeat(IMAGE_LIMIT)}`, alt: "sky" }))).toBe(
      "*\\[image: sky, too big to put in this file\\]*\n",
    );
    expect(md(p(text("a"), node("inlineMath", { latex: "\\placeholder{}" })), node("displayMath", { latex: "" }))).toBe("a\n");
    expect(md(p(node("equationRef", { target: "gone" })))).toBe("(?)\n");
  });

  it("is never empty", () => {
    expect(toMarkdown({ type: "doc", content: [{ type: "paragraph" }] }, "Untitled")).toBe("# Untitled\n");
  });
});
