// Equation numbers: (1), (2)… counted from the top of the note, never stored,
// so adding one in the middle renumbers the rest. Pure, so it's easy to test.
import type { Node as PMNode } from "@tiptap/pm/model";

export interface NumberedEquation {
  n: number;
  pos: number;
  latex: string;
  mathId: string | null;
}

/** Every numbered display formula, in page order. */
export function numberedEquations(doc: PMNode): NumberedEquation[] {
  const out: NumberedEquation[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "displayMath" || node.attrs.numbered !== true) return true;
    out.push({
      n: out.length + 1,
      pos,
      latex: String(node.attrs.latex ?? ""),
      mathId: typeof node.attrs.mathId === "string" ? node.attrs.mathId : null,
    });
    return false;
  });
  return out;
}

/** A display formula, numbered or not: what an equation reference can point at. */
export interface DisplayEquation {
  pos: number;
  latex: string;
  mathId: string | null;
  /** Its number, or null if it isn't numbered. */
  n: number | null;
}

/** Every display formula, in page order, with its number if it has one. */
export function displayEquations(doc: PMNode): DisplayEquation[] {
  const out: DisplayEquation[] = [];
  let n = 0;
  doc.descendants((node, pos) => {
    if (node.type.name !== "displayMath") return true;
    out.push({
      pos,
      latex: String(node.attrs.latex ?? ""),
      mathId: typeof node.attrs.mathId === "string" && node.attrs.mathId ? node.attrs.mathId : null,
      n: node.attrs.numbered === true ? ++n : null,
    });
    return false;
  });
  return out;
}

/** What a reference to `target` should say: the number, or why there isn't one. */
export type RefState = { state: "ok"; n: number; pos: number } | { state: "unnumbered"; pos: number } | { state: "missing" };

/** Look up every equation by its mathId, for references (screen and exports). */
export function refStates(equations: readonly DisplayEquation[]): (target: unknown) => RefState {
  const byId = new Map<string, DisplayEquation>();
  for (const e of equations) if (e.mathId && !byId.has(e.mathId)) byId.set(e.mathId, e);
  return (target) => {
    const e = typeof target === "string" ? byId.get(target) : undefined;
    if (!e) return { state: "missing" };
    return e.n === null ? { state: "unnumbered", pos: e.pos } : { state: "ok", n: e.n, pos: e.pos };
  };
}

/** The text a reference shows. */
export function refText(ref: RefState): string {
  return ref.state === "ok" ? `(${ref.n})` : "(?)";
}
