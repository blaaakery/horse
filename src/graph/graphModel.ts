// What a graph block stores (ARCHITECTURE.md "graphBlock"), and how its
// formulas stay linked to the note's (ROADMAP Milestone 6: "editing the
// note's equation updates the graph"). A linked expression keeps the id of a
// formula in the note (its `mathId`) and always shows that formula's current
// LaTeX; its own `latex` is only a copy, used if the formula is deleted.
import type { Node as PMNode } from "@tiptap/pm/model";

/** Series colors, as theme token names (design/tokens.json: l1, l2, l3). */
export const SERIES = ["l1", "l2", "l3"] as const;
export type Series = (typeof SERIES)[number];

export interface GraphExpression {
  id: string;
  latex: string;
  color: Series;
  /** The linked formula's mathId, or null for an expression typed in the graph itself. */
  source: string | null;
}

export interface GraphVariable {
  name: string;
  value: number;
  min: number;
  max: number;
}

export interface GraphView {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
  grid: boolean;
}

export interface GraphAttrs {
  expressions: GraphExpression[];
  variables: GraphVariable[];
  view: GraphView;
  /** Size on the page, in inches. */
  width: number;
  height: number;
}

export const DEFAULT_VIEW: GraphView = { xmin: -10, xmax: 10, ymin: -6, ymax: 6, grid: true };
export const DEFAULT_SIZE = { width: 6.5, height: 3.5 };

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** A slider for a name the graph hasn't seen before. */
export function defaultVariable(name: string): GraphVariable {
  return { name, value: 1, min: -10, max: 10 };
}

/** Where the formula with this mathId is, and its LaTeX, or null if it's gone. */
export function findMath(doc: PMNode, mathId: string): { pos: number; latex: string } | null {
  let found: { pos: number; latex: string } | null = null;
  doc.descendants((n, pos) => {
    if (found) return false;
    if ((n.type.name === "inlineMath" || n.type.name === "displayMath") && n.attrs.mathId === mathId) {
      found = { pos, latex: String(n.attrs.latex ?? "") };
      return false;
    }
    return true;
  });
  return found;
}

/** Each expression with the LaTeX to plot now (the linked formula's, if it still exists). */
export function currentLatex(doc: PMNode, expressions: readonly GraphExpression[]): (GraphExpression & { linked: boolean })[] {
  return expressions.map((e) => {
    const src = e.source ? findMath(doc, e.source) : null;
    return { ...e, latex: src ? src.latex : e.latex, linked: src !== null };
  });
}

/** Read a graph node's attributes, filling in anything missing (older files, hand edits). */
export function readGraph(attrs: Record<string, unknown>): GraphAttrs {
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const view = (attrs.view ?? {}) as Partial<GraphView>;
  return {
    expressions: arr<GraphExpression>(attrs.expressions).map((e, i) => ({
      id: typeof e.id === "string" ? e.id : `e${i}`,
      latex: typeof e.latex === "string" ? e.latex : "",
      color: SERIES.includes(e.color) ? e.color : SERIES[i % SERIES.length]!,
      source: typeof e.source === "string" ? e.source : null,
    })),
    variables: arr<GraphVariable>(attrs.variables).filter((v) => typeof v.name === "string"),
    view: {
      xmin: num(view.xmin, DEFAULT_VIEW.xmin),
      xmax: num(view.xmax, DEFAULT_VIEW.xmax),
      ymin: num(view.ymin, DEFAULT_VIEW.ymin),
      ymax: num(view.ymax, DEFAULT_VIEW.ymax),
      grid: typeof view.grid === "boolean" ? view.grid : DEFAULT_VIEW.grid,
    },
    width: num(attrs.width, DEFAULT_SIZE.width),
    height: num(attrs.height, DEFAULT_SIZE.height),
  };
}
