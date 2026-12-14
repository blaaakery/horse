// File ▸ Export as LaTeX…: turns a note into a .tex file that compiles with
// pdflatex. Formulas go out exactly as their LaTeX; text is escaped. Things
// LaTeX has no plain equivalent for (comments, highlight colors, fonts) are
// dropped or kept as % comments, so the output stays a clean starting point.
import type { JSONContent } from "@tiptap/core";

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
  return text.replace(/[\\{}$&#%_^~]/g, (c) => ESCAPES[c] ?? c);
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

function inline(nodes: readonly JSONContent[] = []): string {
  return nodes
    .map((n) => {
      if (n.type === "text") return applyMarks(escapeLatex(n.text ?? ""), n.marks);
      if (n.type === "inlineMath") return `$${String(n.attrs?.latex ?? "")}$`;
      if (n.type === "hardBreak") return "\\\\\n";
      return inline(n.content);
    })
    .join("");
}

const SECTION = ["section", "subsection", "subsubsection"] as const;
const ALIGN: Record<string, string> = { center: "center", right: "flushright" };

function block(n: JSONContent): string {
  switch (n.type) {
    case "paragraph": {
      const text = inline(n.content);
      const env = ALIGN[String(n.attrs?.textAlign ?? "")];
      return env && text ? `\\begin{${env}}\n${text}\n\\end{${env}}` : text;
    }
    case "heading": {
      const level = Math.min(Math.max(Number(n.attrs?.level ?? 1), 1), 3);
      return `\\${SECTION[level - 1]}*{${inline(n.content)}}`;
    }
    case "displayMath": {
      const latex = String(n.attrs?.latex ?? "");
      return n.attrs?.numbered ? `\\begin{equation}\n${latex}\n\\end{equation}` : `\\[\n${latex}\n\\]`;
    }
    case "bulletList":
    case "orderedList": {
      const env = n.type === "bulletList" ? "itemize" : "enumerate";
      const items = (n.content ?? []).map((li) => `  \\item ${blocks(li.content).replace(/\n/g, "\n  ")}`);
      return `\\begin{${env}}\n${items.join("\n")}\n\\end{${env}}`;
    }
    case "blockquote":
      return `\\begin{quote}\n${blocks(n.content)}\n\\end{quote}`;
    case "horizontalRule":
      return "\\noindent\\rule{\\linewidth}{0.4pt}";
    case "table":
      return table(n);
    case "graphBlock": {
      const exprs = Array.isArray(n.attrs?.expressions) ? (n.attrs.expressions as { latex?: string }[]) : [];
      return exprs.map((e) => `% graph of: ${String(e.latex ?? "").replace(/\n/g, " ")}`).join("\n") || "% graph";
    }
    case "image":
      return `% image: ${escapeLatex(String(n.attrs?.alt || "picture"))} (not exported)`;
    default:
      return blocks(n.content);
  }
}

function table(n: JSONContent): string {
  const rows = n.content ?? [];
  const cols = Math.max(1, ...rows.map((r) => (r.content ?? []).reduce((k, c) => k + Number(c.attrs?.colspan ?? 1), 0)));
  const lines = rows.map((r) => {
    const cells = (r.content ?? []).map((c) => {
      const text = blocks(c.content).replace(/\n\n/g, " ");
      const body = c.type === "tableHeader" ? `\\textbf{${text}}` : text;
      const span = Number(c.attrs?.colspan ?? 1);
      return span > 1 ? `\\multicolumn{${span}}{|l|}{${body}}` : body;
    });
    return `${cells.join(" & ")} \\\\ \\hline`;
  });
  return `\\begin{tabular}{|${"l|".repeat(cols)}}\n\\hline\n${lines.join("\n")}\n\\end{tabular}`;
}

function blocks(nodes: readonly JSONContent[] = []): string {
  return nodes
    .map(block)
    .filter((b) => b.trim() !== "")
    .join("\n\n");
}

/** A whole .tex document for the note. */
export function toLatexDocument(doc: JSONContent, title: string): string {
  return [
    "% Exported from horse.",
    "\\documentclass[12pt]{article}",
    "\\usepackage[utf8]{inputenc}",
    "\\usepackage{amsmath,amssymb}",
    "\\usepackage[normalem]{ulem}",
    "\\usepackage{hyperref}",
    "\\usepackage[margin=1in]{geometry}",
    "",
    `\\title{${escapeLatex(title)}}`,
    "\\date{}",
    "",
    "\\begin{document}",
    "\\maketitle",
    "",
    blocks(doc.content),
    "",
    "\\end{document}",
    "",
  ].join("\n");
}
