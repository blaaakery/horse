// Short helpers for writing templates as data: h1(), p(), eq(), table()…
// They build ordinary horse document nodes, nothing template-only.
//
// In any text, $…$ is an inline formula: p("Mass $M$ in kg").
// Write formulas with String.raw, so \frac stays \frac.
import type { JSONContent } from "@tiptap/core";
import type { NoteSymbol } from "../math/symbols";

type Node = JSONContent;

function inline(text: string, marks?: Node["marks"]): Node[] {
  return text.split("$").flatMap((part, i): Node[] => {
    if (part === "") return [];
    if (i % 2 === 1) return [{ type: "inlineMath", attrs: { latex: part } }];
    return [{ type: "text", text: part, ...(marks ? { marks } : {}) }];
  });
}

const block = (type: string, content: Node[], attrs?: Node["attrs"]): Node => ({
  type,
  ...(attrs ? { attrs } : {}),
  ...(content.length > 0 ? { content } : {}),
});

export const doc = (...content: Node[]): Node => ({ type: "doc", content });
export const h1 = (text: string): Node => block("heading", inline(text), { level: 1 });
export const h2 = (text: string): Node => block("heading", inline(text), { level: 2 });
export const h3 = (text: string): Node => block("heading", inline(text), { level: 3 });
/** A paragraph. No text gives an empty line. */
export const p = (text = ""): Node => block("paragraph", inline(text));
/** A paragraph that starts with a bold label: "Given: …". */
export const labelled = (label: string, text = ""): Node => block("paragraph", [...inline(`${label}: `, [{ type: "bold" }]), ...inline(text)]);
/** A formula on its own line. */
export const eq = (latex: string): Node => ({ type: "displayMath", attrs: { latex, numbered: false } });
/** A numbered one. */
export const numbered = (latex: string): Node => ({ type: "displayMath", attrs: { latex, numbered: true } });
export const pageBreak = (): Node => ({ type: "pageBreak" });

const item = (text: string): Node => block("listItem", [p(text)]);
export const bullets = (...items: string[]): Node => block("bulletList", items.map(item));
export const steps = (...items: string[]): Node => block("orderedList", items.map(item));
export const checklist = (...items: string[]): Node =>
  block(
    "taskList",
    items.map((t) => block("taskItem", [p(t)], { checked: false })),
  );

/** A cell is text (with $formulas$) or ready-made blocks. */
export type Cell = string | Node[];

/**
 * A table. `head` is the top row ([] for none). `widths` are column widths in
 * pixels; the text area of a letter page is 624.
 */
export function table(head: Cell[], rows: Cell[][], widths?: number[]): Node {
  const row = (cells: Cell[], type: "tableHeader" | "tableCell"): Node =>
    block(
      "tableRow",
      cells.map((c, i) => block(type, typeof c === "string" ? [p(c)] : c, widths ? { colwidth: [widths[i]] } : undefined)),
    );
  return block("table", [...(head.length > 0 ? [row(head, "tableHeader")] : []), ...rows.map((r) => row(r, "tableCell"))]);
}

/** A formula sheet's table: what it is (and when to use it), then the formula. */
export const formulas = (...rows: [what: string, latex: string][]): Node =>
  table(
    [],
    rows.map(([what, latex]) => [what, [eq(latex)]]),
    [236, 388],
  );

/** A constant or letter the note knows the value of (symbols.json). */
export const sym = (name: string, latex: string, meaning: string, value: number | null = null, unit = ""): NoteSymbol => ({
  name,
  latex,
  meaning,
  value,
  unit,
});
