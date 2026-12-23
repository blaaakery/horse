// What all three exporters need to read from a note: equation numbers, a
// graph's current formulas, and safe access to attributes (which come from a
// file, so any of them may be missing or wrong).
import type { JSONContent } from "@tiptap/core";

export const str = (v: unknown): string => (typeof v === "string" ? v : "");
export const num = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** Every node, in page order. */
export function walk(node: JSONContent, visit: (n: JSONContent) => void): void {
  visit(node);
  node.content?.forEach((child) => walk(child, visit));
}

export interface Equations {
  /** The number of a numbered display formula node. */
  number: (node: JSONContent) => number | null;
  /** The number of the equation with this mathId, or null if there's no such numbered equation. */
  byId: (mathId: unknown) => number | null;
}

/** Numbers counted from the top, like numberedEquations() in editor/numbering.ts, on the saved JSON. */
export function equations(doc: JSONContent): Equations {
  const numbers = new Map<JSONContent, number>();
  const ids = new Map<string, number>();
  walk(doc, (n) => {
    if (n.type !== "displayMath" || n.attrs?.numbered !== true) return;
    const next = numbers.size + 1;
    numbers.set(n, next);
    const id = str(n.attrs.mathId);
    if (id && !ids.has(id)) ids.set(id, next);
  });
  return { number: (n) => numbers.get(n) ?? null, byId: (id) => ids.get(str(id)) ?? null };
}

/** What a graph plots now: the linked formula's LaTeX if it's still in the note, else its own copy. */
export function graphFormulas(doc: JSONContent, graph: JSONContent): string[] {
  const linked = new Map<string, string>();
  walk(doc, (n) => {
    const id = str(n.attrs?.mathId);
    if (id && (n.type === "inlineMath" || n.type === "displayMath") && !linked.has(id)) linked.set(id, str(n.attrs?.latex));
  });
  const list: unknown = graph.attrs?.expressions;
  if (!Array.isArray(list)) return [];
  return list
    .map((e: unknown) => {
      const x = (typeof e === "object" && e !== null ? e : {}) as { latex?: unknown; source?: unknown };
      return linked.get(str(x.source)) ?? str(x.latex);
    })
    .filter((s) => s !== "");
}
