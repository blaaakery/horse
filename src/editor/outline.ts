// The Navigator's view of a note: its headings and its equations, in page
// order, each with its position so a click can jump there.
//
// It reads only what it needs from the document (`descendants`), so it can be
// tested without an editor.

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

export interface Outline {
  headings: OutlineHeading[];
  equations: OutlineEquation[];
}

export const EMPTY_OUTLINE: Outline = { headings: [], equations: [] };

/** The part of a ProseMirror node this file uses. */
export interface OutlineNode {
  type: { name: string };
  attrs: Record<string, unknown>;
  textContent: string;
}
export interface OutlineSource {
  descendants(visit: (node: OutlineNode, pos: number) => boolean | void): void;
}

export function outlineOf(doc: OutlineSource): Outline {
  const out: Outline = { headings: [], equations: [] };
  doc.descendants((node, pos) => {
    const name = node.type.name;
    if (name === "heading") {
      const text = node.textContent.trim();
      // An empty heading has nothing to show or to jump to.
      if (text) out.headings.push({ level: Number(node.attrs.level) || 1, text, pos });
      return false; // nothing inside a heading is a heading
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
