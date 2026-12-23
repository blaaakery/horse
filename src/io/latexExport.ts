// File ▸ Export as LaTeX…: turns a note into a .tex file that compiles with
// pdflatex. Formulas go out exactly as their LaTeX; text is escaped. Things
// LaTeX has no plain equivalent for (comments, highlight colors, fonts) are
// dropped or kept as % comments, so the output stays a clean starting point.
import type { JSONContent } from "@tiptap/core";
import { diagramToTikz } from "../diagram/tikz";
import { cleanLatex, isEmptyMath } from "./cleanLatex";
import { equations, graphFormulas, type Equations } from "./exportDoc";
import { parseTex } from "./tex";
import { SYMBOLS } from "./texSymbols";

/** A typed symbol (π, →, ≤…) and the command that draws it: pdflatex can't read most of them as they are. */
const TYPED = new Map<string, string>();
for (const [name, c] of Object.entries(SYMBOLS)) {
  if (c.charCodeAt(0) > 0xff && !TYPED.has(c) && /^[a-zA-Z]+$/.test(name) && name !== "euro") TYPED.set(c, `\\${name}`);
}
for (const [c, command] of [["±", "\\pm"], ["×", "\\times"], ["÷", "\\div"], ["¬", "\\neg"], ["·", "\\cdot"], ["−", "-"], ["°", "{}^{\\circ}"], ["²", "^{2}"], ["³", "^{3}"]]) {
  TYPED.set(c, command);
}
const TYPED_PATTERN = new RegExp(`[${[...TYPED.keys()].join("")}]`, "gu");

/** A formula as pdflatex can take it. */
export function latexMath(latex: string): string {
  return cleanLatex(latex)
    .replace(TYPED_PATTERN, (c) => `${TYPED.get(c)}{}`)
    .replace(/\n\s*\n/g, "\n");
}

/** Characters that mean something to LaTeX, written so they print as themselves. */
const ESCAPES: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  $: "\\$",
  "&": "\\&",
  "#": "\\#",
  "%": "\\%",
  _: "\\_",
  "^": "\\textasciicircum{}",
  "~": "\\textasciitilde{}",
};

export function escapeLatex(text: string): string {
  return text.replace(/[\\{}$&#%_^~]/g, (c) => ESCAPES[c] ?? c).replace(TYPED_PATTERN, (c) => `\\ensuremath{${TYPED.get(c)}}`);
}

type Mark = NonNullable<JSONContent["marks"]>[number];

/** Wrap text in the commands for its marks (bold, italic, link…). */
function applyMarks(text: string, marks: readonly Mark[] = []): string {
  let out = text;
  for (const m of marks) {
    switch (m.type) {
      case "bold":
        out = `\\textbf{${out}}`;
        break;
      case "italic":
        out = `\\emph{${out}}`;
        break;
      case "underline":
        out = `\\underline{${out}}`;
        break;
      case "strike":
        out = `\\sout{${out}}`;
        break;
      case "superscript":
        out = `\\textsuperscript{${out}}`;
        break;
      case "subscript":
        out = `\\textsubscript{${out}}`;
        break;
      case "link":
        out = `\\href{${String(m.attrs?.href ?? "").replace(/[%#\\]/g, (c) => `\\${c}`)}}{${out}}`;
        break;
      default:
        break; // fonts, colors, highlights and comments have no plain LaTeX form
    }
  }
  return out;
}

interface State {
  doc: JSONContent;
  numbers: Equations;
}

/** An equation's \label, safe for LaTeX. */
const label = (mathId: unknown): string => `eq:${String(mathId).replace(/[^a-zA-Z0-9-]/g, "-")}`;

function inline(nodes: readonly JSONContent[] = [], state: State): string {
  return nodes
    .map((n) => {
      if (n.type === "text") return applyMarks(escapeLatex(n.text ?? ""), n.marks);
      if (n.type === "inlineMath") {
        const latex = String(n.attrs?.latex ?? "");
        return isEmptyMath(latex) ? "" : `$${latexMath(latex)}$`;
      }
      if (n.type === "equationRef") {
        return state.numbers.byId(n.attrs?.target) === null ? "(?)" : `\\eqref{${label(n.attrs?.target)}}`;
      }
      if (n.type === "hardBreak") return "\\\\{}\n";
      return inline(n.content, state);
    })
    .join("");
}

const SECTION = ["section", "subsection", "subsubsection"] as const;
const ALIGN: Record<string, string> = { center: "center", right: "flushright" };

function display(n: JSONContent, state: State): string {
  const source = String(n.attrs?.latex ?? "");
  const numbered = state.numbers.number(n) !== null;
  if (!numbered && isEmptyMath(source)) return "";
  let math = latexMath(source);
  // Lines and alignment points need an environment inside the display.
  const top = parseTex(source);
  if (top.some((x) => x.t === "nl" || x.t === "align")) {
    const env = top.some((x) => x.t === "align") ? "aligned" : "gathered";
    math = `\\begin{${env}}\n${math}\n\\end{${env}}`;
  }
  if (!numbered) return `\\[\n${math}\n\\]`;
  const id = typeof n.attrs?.mathId === "string" && n.attrs.mathId ? `\\label{${label(n.attrs.mathId)}}\n` : "";
  return `\\begin{equation}\n${id}${math}\n\\end{equation}`;
}

/** The text of one list item, indented under its \item. */
function item(li: JSONContent, state: State, box = ""): string {
  const body = blocks(li.content, state).replace(/\n/g, "\n  ");
  // "\item [x]" would read the bracket as a label.
  return `  \\item${box}${body.startsWith("[") ? "{}" : ""} ${body}`;
}

function block(n: JSONContent, state: State): string {
  switch (n.type) {
    case "paragraph": {
      const text = inline(n.content, state);
      const env = ALIGN[String(n.attrs?.textAlign ?? "")];
      return env && text ? `\\begin{${env}}\n${text}\n\\end{${env}}` : text;
    }
    case "heading": {
      const level = Math.min(Math.max(Number(n.attrs?.level) || 1, 1), 3);
      return `\\${SECTION[level - 1]}*{${inline(n.content, state)}}`;
    }
    case "displayMath":
      return display(n, state);
    case "bulletList":
    case "orderedList":
    case "taskList": {
      const env = n.type === "orderedList" ? "enumerate" : "itemize";
      const items = (n.content ?? []).map((li) =>
        item(li, state, n.type === "taskList" ? `[$${li.attrs?.checked === true ? "\\boxtimes" : "\\square"}$]` : ""),
      );
      return items.length ? `\\begin{${env}}\n${items.join("\n")}\n\\end{${env}}` : "";
    }
    case "blockquote":
      return `\\begin{quote}\n${blocks(n.content, state)}\n\\end{quote}`;
    case "horizontalRule":
      return "\\noindent\\rule{\\linewidth}{0.4pt}";
    case "pageBreak":
      return "\\newpage";
    case "table":
      return table(n, state);
    case "graphBlock": {
      const formulas = graphFormulas(state.doc, n).map((f) => `$${latexMath(f).replace(/\n/g, " ")}$`);
      return missing(`graph${formulas.length ? ` of ${formulas.join(", ")}` : ""}`);
    }
    case "diagramBlock":
      return diagramToTikz(n.attrs, { text: escapeLatex, math: (m) => `$${latexMath(m)}$` });
    case "image":
      return missing(`picture: ${escapeLatex(String(n.attrs?.alt || "untitled").replace(/\s+/g, " "))}`);
    default:
      return blocks(n.content, state);
  }
}

/** Graphs and pictures can't go in a .tex file on their own: a line on the page says what belongs there. */
const missing = (what: string): string => `\\begin{center}\\emph{[${what}]}\\end{center}`;

function table(n: JSONContent, state: State): string {
  // Cells on a grid, so a cell that spans rows leaves its place empty below.
  const grid: ({ body: string; span: number } | null | undefined)[][] = [];
  (n.content ?? []).forEach((r, y) => {
    grid[y] ??= [];
    let x = 0;
    for (const c of r.content ?? []) {
      while (grid[y][x] !== undefined) x++;
      // No display math inside a tabular cell, and lists need a box of their own.
      let text = blocks(c.content, state)
        .replace(/\\\[\n([\s\S]*?)\n\\\]/g, "$\\displaystyle $1$$")
        .replace(/\n\n/g, " ");
      if (/\\begin\{(itemize|enumerate|quote|equation)\}/.test(text)) text = `\\begin{minipage}[t]{0.3\\linewidth}${text}\\end{minipage}`;
      const span = Math.max(1, Number(c.attrs?.colspan) || 1);
      const down = Math.max(1, Math.min(Number(c.attrs?.rowspan) || 1, (n.content?.length ?? 1) - y));
      for (let dy = 0; dy < down; dy++) {
        grid[y + dy] ??= [];
        for (let dx = 0; dx < span; dx++) {
          grid[y + dy][x + dx] = dx > 0 ? null : { body: dy === 0 ? (c.type === "tableHeader" && text ? `\\textbf{${text}}` : text) : "", span };
        }
      }
      x += span;
    }
  });
  const cols = Math.max(1, ...grid.map((r) => r.length));
  const lines = grid.map((r) => {
    const cells: string[] = [];
    for (let x = 0; x < cols; x++) {
      const c = r[x];
      if (c === null) continue; // covered by the cell to the left
      const body = c?.body ?? "";
      cells.push(c && c.span > 1 ? `\\multicolumn{${c.span}}{|l|}{${body}}` : body);
    }
    return `${cells.join(" & ")} \\\\ \\hline`;
  });
  return `\\begin{tabular}{|${"l|".repeat(cols)}}\n\\hline\n${lines.join("\n")}\n\\end{tabular}`;
}

function blocks(nodes: readonly JSONContent[] | undefined, state: State): string {
  return (nodes ?? [])
    .map((n) => block(n, state))
    .filter((b) => b.trim() !== "")
    .join("\n\n");
}

/** Packages only some formulas need. */
const EXTRA_PACKAGES: readonly [RegExp, string][] = [
  [/\\(textcolor|colorbox|color)\b/, "xcolor"],
  [/\\b?cancel\b/, "cancel"],
  [/\\mathscr\b/, "mathrsfs"],
  [/\\bm\b/, "bm"],
  [/\\begin\{tikzpicture\}/, "tikz"],
];

/** A whole .tex document for the note. */
export function toLatexDocument(doc: JSONContent, title: string): string {
  const body = blocks(doc.content, { doc, numbers: equations(doc) });
  return [
    "% Exported from horse.",
    "\\documentclass[12pt]{article}",
    "\\usepackage[utf8]{inputenc}",
    // Without T1, a typed < or > prints as ¡ or ¿.
    "\\usepackage[T1]{fontenc}",
    "\\usepackage{lmodern}",
    "\\usepackage{amsmath,amssymb}",
    "\\usepackage[normalem]{ulem}",
    ...EXTRA_PACKAGES.filter(([used]) => used.test(body)).map(([, name]) => `\\usepackage{${name}}${name === "tikz" ? "\n\\usetikzlibrary{arrows.meta}" : ""}`),
    "\\usepackage{hyperref}",
    "\\usepackage[margin=1in]{geometry}",
    "",
    `\\title{${escapeLatex(title)}}`,
    "\\date{}",
    "",
    "\\begin{document}",
    "\\maketitle",
    "",
    body,
    "",
    "\\end{document}",
    "",
  ].join("\n");
}
