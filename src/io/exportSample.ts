// A note with one of everything, for the export tests.
import type { JSONContent } from "@tiptap/core";

/** A 1 × 1 PNG. */
export const PNG_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

export const text = (value: string, ...marks: (string | [string, Record<string, unknown>])[]): JSONContent => ({
  type: "text",
  text: value,
  marks: marks.map((m) => (typeof m === "string" ? { type: m } : { type: m[0], attrs: m[1] })),
});
export const p = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
export const node = (type: string, attrs: Record<string, unknown> = {}, content?: JSONContent[]): JSONContent => ({
  type,
  attrs,
  ...(content ? { content } : {}),
});
const math = (latex: string) => node("inlineMath", { latex });
const item = (...content: JSONContent[]) => node("listItem", {}, content);
const task = (checked: boolean, value: string) => node("taskItem", { checked }, [p(text(value))]);
const cell = (type: string, value: string, attrs: Record<string, unknown> = {}) => node(type, attrs, [p(text(value))]);
const row = (...cells: JSONContent[]) => node("tableRow", {}, cells);

export const SAMPLE: JSONContent = {
  type: "doc",
  content: [
    node("heading", { level: 1 }, [text("Kepler's laws")]),
    p(
      text("Planets move in "),
      text("ellipses", "bold", ["comment", { text: "with the Sun\nat one focus" }]),
      text(" with ", ["comment", { text: "with the Sun\nat one focus" }]),
      math("e<1"),
      text(". See "),
      node("equationRef", { target: "third" }),
      text("."),
    ),
    node("heading", { level: 2 }, [text("Third law")]),
    node("displayMath", { latex: "T^2=\\frac{4\\pi^2}{GM}a^3", numbered: true, mathId: "third" }),
    node("displayMath", { latex: "\\int_0^{\\infty}e^{-x}\\,dx=1", numbered: false }),
    node("displayMath", { latex: "\\begin{pmatrix}a & b\\\\ c & d\\end{pmatrix}\\binom{n}{k}\\sum_{n=1}^{\\placeholder{}}\\sqrt[3]{\\vec{v}}", numbered: true, mathId: "m2" }),
    node("heading", { level: 3 }, [text("Marks")]),
    p(
      text("italic ", "italic"),
      text("under ", "underline"),
      text("struck ", "strike"),
      text("H"),
      text("2", "subscript"),
      text("O x"),
      text("2", "superscript"),
      text(" big red", ["textStyle", { fontFamily: "'Courier New'", fontSize: "16pt", color: "rgb(201, 33, 30)" }]),
      text(" marked", ["highlight", { color: "#FFFF00" }]),
      text(" site", ["link", { href: "https://example.org/a b?x=1&y=2" }]),
      node("hardBreak"),
      text("next\tline <&>"),
    ),
    node("paragraph", { textAlign: "center", indent: 1, lineSpacing: 2, spaceAbove: 0.1, spaceBelow: 0.2 }, [text("centred")]),
    node("bulletList", {}, [item(p(text("one")), node("orderedList", { start: 3 }, [item(p(text("three")))])), item(p(math("x^2")))]),
    node("orderedList", {}, [item(p(text("again from one")))]),
    node("taskList", {}, [task(true, "done"), task(false, "to do")]),
    node("blockquote", {}, [p(text("Quoted")), node("bulletList", {}, [item(p(text("quoted item")))])]),
    node("table", {}, [
      row(cell("tableHeader", "planet", { colwidth: [120] }), cell("tableHeader", "a | AU"), cell("tableHeader", "T")),
      row(cell("tableCell", "Earth", { rowspan: 2 }), cell("tableCell", "1", { colspan: 2 })),
      row(cell("tableCell", "1.0"), cell("tableCell", "yr")),
    ]),
    node("horizontalRule"),
    node("pageBreak"),
    node("graphBlock", { expressions: [{ id: "a", latex: "y=x", color: "l1", source: "third" }], width: 6.5, height: 3.5 }),
    node("diagramBlock"),
    node("image", { src: PNG_URL, alt: "dot" }),
    p(),
  ],
};
