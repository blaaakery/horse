// File ▸ Export as Markdown…: GitHub / Obsidian flavoured. Formulas stay LaTeX
// between $ and $$ (with \tag for numbered ones), tables and checklists use the
// usual extensions, and what Markdown can't say (underline, highlight, page
// breaks) is written as the small bit of HTML both of those show. Comments go
// out as <!-- --> so they're kept without being shown.
import { diagramLabels } from "../diagram/tikz";
import type { JSONContent } from "@tiptap/core";
import { cleanLatex, isEmptyMath } from "./cleanLatex";
import { equations, graphFormulas, str, type Equations } from "./exportDoc";

/** Pictures bigger than this would swamp the file (and editors choke on them), so they're named instead. */
export const IMAGE_LIMIT = 200_000;

type Mark = NonNullable<JSONContent["marks"]>[number];

interface State {
  doc: JSONContent;
  numbers: Equations;
  /** Inside a table cell, "|" and line breaks would break the table. */
  cell: boolean;
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function escapeMarkdown(s: string): string {
  return s.replace(/[\\`*_[\]<$|~]/g, "\\$&");
}

/** A line of text that happens to look like a heading, list or rule. */
function escapeLineStart(line: string): string {
  return line.replace(/^(\s*)(#{1,6}(?=\s|$)|>|[-+](?=\s|$)|-{3,}|={3,})/, "$1\\$2").replace(/^(\s*\d+)([.)])(?=\s|$)/, "$1\\$2");
}

/** Outermost first. */
const ORDER = ["link", "bold", "italic", "strike", "underline", "highlight", "superscript", "subscript"];

function wrappers(marks: readonly Mark[]): { key: string; open: string; close: string }[] {
  const out: { rank: number; key: string; open: string; close: string }[] = [];
  for (const m of marks) {
    const rank = ORDER.indexOf(m.type);
    if (rank < 0) continue; // fonts, colors, sizes and comments are handled elsewhere or dropped
    let pair: [string, string];
    let key = m.type;
    if (m.type === "link") {
      const href = str(m.attrs?.href).replace(/[ ()<>]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
      if (!href) continue;
      pair = ["[", `](${href})`];
      key += href;
    } else if (m.type === "bold") pair = ["**", "**"];
    else if (m.type === "italic") pair = ["*", "*"];
    else if (m.type === "strike") pair = ["~~", "~~"];
    else {
      const tag = m.type === "underline" ? "u" : m.type === "highlight" ? "mark" : m.type === "superscript" ? "sup" : "sub";
      pair = [`<${tag}>`, `</${tag}>`];
    }
    out.push({ rank, key, open: pair[0], close: pair[1] });
  }
  return out.sort((a, b) => a.rank - b.rank);
}

function inlineMath(latex: string, state: State): string {
  if (isEmptyMath(latex)) return "";
  let tex = cleanLatex(latex).replace(/\s*\n\s*/g, " ");
  // GitHub splits table cells on "|" before it looks for math.
  if (state.cell) tex = tex.replace(/\\\|/g, "\\Vert{}").replace(/\|/g, "\\vert{}");
  return `$${tex}$`;
}

function inline(nodes: readonly JSONContent[] = [], state: State): string {
  let out = "";
  const open: ReturnType<typeof wrappers> = [];
  /** Close marks down to `keep`; spaces move outside, or "**bold **" wouldn't be bold. */
  const closeTo = (keep: number) => {
    if (open.length <= keep) return;
    const trailing = /[ \t]*$/.exec(out)?.[0] ?? "";
    out = out.slice(0, out.length - trailing.length);
    while (open.length > keep) out += open.pop()?.close;
    out += trailing;
  };
  let comment = "";
  const endComment = () => {
    if (!comment) return;
    closeTo(0);
    const trailing = /[ \t]*$/.exec(out)?.[0] ?? "";
    out = `${out.slice(0, out.length - trailing.length)} <!-- comment: ${comment.replace(/--+/g, "-").replace(/\s*\n\s*/g, " ")} -->${trailing}`;
    comment = "";
  };

  for (const n of nodes) {
    const marks = n.marks ?? [];
    const note = str(marks.find((m) => m.type === "comment")?.attrs?.text);
    if (comment && note !== comment) endComment();
    if (note) comment = note;

    let piece: string;
    if (n.type === "text") piece = escapeMarkdown(n.text ?? "");
    else if (n.type === "inlineMath") piece = inlineMath(str(n.attrs?.latex), state);
    else if (n.type === "equationRef") piece = `(${state.numbers.byId(n.attrs?.target) ?? "?"})`;
    else if (n.type === "hardBreak") piece = state.cell ? "<br>" : "\\\n";
    else piece = inline(n.content, state);
    if (!piece) continue;

    const want = wrappers(marks);
    let same = 0;
    while (same < open.length && same < want.length && open[same].key === want[same].key) same++;
    closeTo(same);
    if (want.length > same) {
      const leading = /^[ \t]*/.exec(piece)?.[0] ?? "";
      if (leading.length === piece.length) {
        out += piece; // only spaces: nothing to mark
        continue;
      }
      out += leading;
      piece = piece.slice(leading.length);
      for (const w of want.slice(same)) {
        out += w.open;
        open.push(w);
      }
    }
    out += piece;
  }
  closeTo(0);
  endComment();
  return out;
}

const indent = (text: string, by: string) => text.split("\n").map((l) => (l ? by + l : l)).join("\n");

function list(n: JSONContent, state: State): string {
  const start = typeof n.attrs?.start === "number" ? n.attrs.start : 1;
  return (n.content ?? [])
    .map((item, i) => {
      const marker =
        n.type === "orderedList" ? `${start + i}. ` : n.type === "taskList" ? (item.attrs?.checked === true ? "- [x] " : "- [ ] ") : "- ";
      // Continuation lines line up under the text, after "- " (not after the checkbox).
      const pad = " ".repeat(n.type === "orderedList" ? marker.length : 2);
      const parts = (item.content ?? []).map((child) => ({ child, md: block(child, state) })).filter((x) => x.md);
      const body = parts
        .map((x, k) => (k === 0 ? "" : ["bulletList", "orderedList", "taskList"].includes(x.child.type ?? "") ? "\n" : "\n\n") + x.md)
        .join("");
      return marker + indent(body, pad).slice(pad.length);
    })
    .join("\n");
}

function table(n: JSONContent, state: State): string {
  const inCell: State = { ...state, cell: true };
  const grid: (string | undefined)[][] = [];
  (n.content ?? []).forEach((row, r) => {
    grid[r] ??= [];
    let c = 0;
    for (const cell of row.content ?? []) {
      while (grid[r][c] !== undefined) c++;
      const text = blocks(cell.content, inCell).replace(/\\?\n+/g, "<br>");
      const across = Math.max(1, Number(cell.attrs?.colspan) || 1);
      const down = Math.max(1, Math.min(Number(cell.attrs?.rowspan) || 1, (n.content?.length ?? 1) - r));
      // Markdown has no merged cells: the text goes in the first, the rest stay empty.
      for (let y = 0; y < down; y++) {
        grid[r + y] ??= [];
        for (let x = 0; x < across; x++) grid[r + y][c + x] = y === 0 && x === 0 ? text : "";
      }
      c += across;
    }
  });
  if (!grid.length) return "";
  const cols = Math.max(1, ...grid.map((r) => r.length));
  const line = (cells: (string | undefined)[]) => `| ${Array.from({ length: cols }, (_, i) => cells[i] ?? "").join(" | ")} |`;
  return [line(grid[0]), line(Array<string>(cols).fill("---")), ...grid.slice(1).map(line)].join("\n");
}

function block(n: JSONContent, state: State): string {
  switch (n.type) {
    case "paragraph": {
      const text = inline(n.content, state);
      return state.cell ? text : text.split("\n").map(escapeLineStart).join("\n");
    }
    case "heading": {
      const level = Math.min(3, Math.max(1, Number(n.attrs?.level) || 1));
      return `${"#".repeat(level)} ${inline(n.content, state).replace(/\\\n/g, " ")}`;
    }
    case "displayMath": {
      const latex = str(n.attrs?.latex);
      const number = state.numbers.number(n);
      if (number === null && isEmptyMath(latex)) return "";
      // A table row is one line, so a $$ block can't go in it.
      if (state.cell) return inlineMath(`\\displaystyle ${latex}${number === null ? "" : `\\qquad(${number})`}`, state);
      // A blank line would end the $$ block.
      const tex = cleanLatex(latex).replace(/\n\s*\n/g, "\n");
      return `$$\n${tex}${number === null ? "" : ` \\tag{${number}}`}\n$$`;
    }
    case "bulletList":
    case "orderedList":
    case "taskList":
      return list(n, state);
    case "blockquote":
      return blocks(n.content, state)
        .split("\n")
        .map((l) => (l ? `> ${l}` : ">"))
        .join("\n");
    case "table":
      return table(n, state);
    case "horizontalRule":
      return "---";
    case "pageBreak":
      return '<div style="page-break-after: always;"></div>';
    case "image": {
      const src = str(n.attrs?.src);
      const alt = str(n.attrs?.alt) || "picture";
      if (!src) return "";
      if (src.length > IMAGE_LIMIT) return `*\\[image: ${escapeMarkdown(alt)}, too big to put in this file\\]*`;
      return `![${escapeMarkdown(alt)}](${src.replace(/[ ()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)})`;
    }
    case "graphBlock": {
      const formulas = graphFormulas(state.doc, n).map((f) => inlineMath(f, state)).filter(Boolean);
      return formulas.length ? `*\\[graph: ${formulas.join(", ")}\\]*` : "*\\[graph\\]*";
    }
    case "diagramBlock": {
      const labels = diagramLabels(n.attrs, { text: escapeMarkdown, math: (m) => inlineMath(m, state) });
      return labels.length ? `*\\[diagram: ${labels.join(", ")}\\]*` : "*\\[diagram\\]*";
    }
    default:
      if (n.type === "text" || n.type === "inlineMath" || n.type === "equationRef") return inline([n], state);
      return n.content ? blocks(n.content, state) : escapeHtml(str(n.text));
  }
}

function blocks(nodes: readonly JSONContent[] = [], state: State): string {
  return nodes
    .map((n) => block(n, state))
    .filter((b) => b.trim() !== "")
    .join("\n\n");
}

/** The note as Markdown. The file's name is its title, so no title line is added. */
export function toMarkdown(doc: JSONContent, title: string): string {
  const body = blocks(doc.content, { doc, numbers: equations(doc), cell: false });
  return body ? `${body}\n` : `# ${escapeMarkdown(title)}\n`;
}
