// The Navigator's view of a note: its headings, equations, graphs, diagrams and
// comments, in page order, each with its position so a click can jump there.
//
// It reads only what it needs from the document (`descendants`), so it can be
// tested without an editor.
import { labelText } from "../diagram/labels";

export interface OutlineHeading {
  level: number;
  text: string;
  pos: number;
}

export interface OutlineEquation {
  latex: string;
  /** Inline in a line of text, or a display equation of its own. */
  display: boolean;
  pos: number;
}

export interface OutlineGraph {
  /** The first expression's LaTeX, for the preview. */
  latex: string;
  pos: number;
}

export interface OutlineDiagram {
  /** Its labels, for the list and the find box. */
  text: string;
  pos: number;
}

export interface OutlineComment {
  /** What the comment says. */
  text: string;
  /** The text it's attached to. */
  quote: string;
  from: number;
  to: number;
}

export interface Outline {
  headings: OutlineHeading[];
  equations: OutlineEquation[];
  graphs: OutlineGraph[];
  diagrams: OutlineDiagram[];
  comments: OutlineComment[];
}

export const EMPTY_OUTLINE: Outline = { headings: [], equations: [], graphs: [], diagrams: [], comments: [] };

/** The part of a ProseMirror node this file uses. */
export interface OutlineNode {
  type: { name: string };
  attrs: Record<string, unknown>;
  textContent: string;
  isText?: boolean;
  text?: string;
  marks?: readonly { type: { name: string }; attrs: Record<string, unknown> }[];
}
export interface OutlineSource {
  descendants(visit: (node: OutlineNode, pos: number) => boolean | void): void;
}

export function outlineOf(doc: OutlineSource): Outline {
  const out: Outline = { headings: [], equations: [], graphs: [], diagrams: [], comments: [] };
  doc.descendants((node, pos) => {
    const name = node.type.name;
    if (node.isText) {
      const comment = node.marks?.find((m) => m.type.name === "comment");
      const text = String(comment?.attrs.text ?? "");
      if (comment && text) {
        const end = pos + (node.text?.length ?? 0);
        const last = out.comments[out.comments.length - 1];
        // One comment can span several text pieces (bold in the middle…): join them.
        if (last && last.text === text && last.to === pos) {
          last.to = end;
          last.quote += node.text ?? "";
        } else out.comments.push({ text, quote: node.text ?? "", from: pos, to: end });
      }
      return false;
    }
    if (name === "graphBlock") {
      const exprs = Array.isArray(node.attrs.expressions) ? (node.attrs.expressions as { latex?: unknown }[]) : [];
      out.graphs.push({ latex: String(exprs[0]?.latex ?? ""), pos });
      return false;
    }
    if (name === "diagramBlock") {
      const items = Array.isArray(node.attrs.items) ? (node.attrs.items as ({ label?: unknown } | null)[]) : [];
      const labels = items.map((i) => (typeof i?.label === "string" ? labelText(i.label) : "")).filter(Boolean);
      out.diagrams.push({ text: labels.join(", "), pos });
      return false;
    }
    if (name === "heading") {
      const text = node.textContent.trim();
      // An empty heading has nothing to show or to jump to.
      if (text) out.headings.push({ level: Number(node.attrs.level) || 1, text, pos });
      return true; // look inside for comments (nothing inside a heading is a heading)
    }
    if (name === "inlineMath" || name === "displayMath") {
      const latex = String(node.attrs.latex ?? "");
      if (latex) out.equations.push({ latex, display: name === "displayMath", pos });
      return false;
    }
    return true;
  });
  return out;
}

/** True if two outlines list the same things, so the sidebar can skip a redraw. */
export function sameOutline(a: Outline, b: Outline): boolean {
  return (
    a.headings.length === b.headings.length &&
    a.equations.length === b.equations.length &&
    a.graphs.length === b.graphs.length &&
    a.comments.length === b.comments.length &&
    a.diagrams.length === b.diagrams.length &&
    a.diagrams.every((d, i) => d.text === b.diagrams[i].text && d.pos === b.diagrams[i].pos) &&
    a.graphs.every((g, i) => g.latex === b.graphs[i].latex && g.pos === b.graphs[i].pos) &&
    a.comments.every((c, i) => c.text === b.comments[i].text && c.from === b.comments[i].from && c.to === b.comments[i].to) &&
    a.headings.every((h, i) => h.text === b.headings[i].text && h.level === b.headings[i].level && h.pos === b.headings[i].pos) &&
    a.equations.every((q, i) => q.latex === b.equations[i].latex && q.pos === b.equations[i].pos)
  );
}

/**
 * The equation just before or just after `from` (the selected equation's
 * position, or the caret), or null at either end of the list.
 */
export function adjacentEquation(equations: OutlineEquation[], from: number, direction: 1 | -1): OutlineEquation | null {
  if (direction === 1) return equations.find((e) => e.pos > from) ?? null;
  for (let i = equations.length - 1; i >= 0; i--) if (equations[i].pos < from) return equations[i];
  return null;
}
