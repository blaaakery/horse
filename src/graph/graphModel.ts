// What a graph block stores (ARCHITECTURE.md "graphBlock"), and how its
// formulas stay linked to the note's (ROADMAP Milestone 6: "editing the
// note's equation updates the graph"). A linked expression keeps the id of a
// formula in the note (its `mathId`) and always shows that formula's current
// LaTeX; its own `latex` is only a copy, used if the formula is deleted.
import type { Node as PMNode } from "@tiptap/pm/model";

/** Series colors, as theme token names (design/tokens.json: l1 … l6). Older notes only use l1 to l3. */
export const SERIES = ["l1", "l2", "l3", "l4", "l5", "l6"] as const;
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
  /** One unit is as long across as it is up (circles look round). */
  equal?: boolean;
  /** Number the x axis in multiples of π; unset means "when the range is a multiple of π". */
  pi?: boolean;
  /** Names written at the ends of the axes. */
  xlabel?: string;
  ylabel?: string;
  /** A polar graph fits itself until you pan or zoom it. */
  manual?: boolean;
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
/** Sizes a graph may be, in inches (the panel and the resize handles agree). */
export const SIZE_LIMITS = { width: [1, 8], height: [1, 9] } as const;

export function newId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** A slider for a name the graph hasn't seen before. */
export function defaultVariable(name: string): GraphVariable {
  // e in a formula that isn't e^… is an orbit's eccentricity.
  if (name === "e") return { name, value: 0.5, min: 0, max: 0.99 };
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

/** Read a graph node's attributes, filling in anything missing or wrong (older files, hand edits). */
export function readGraph(attrs: Record<string, unknown>): GraphAttrs {
  const objects = (v: unknown): Record<string, unknown>[] =>
    Array.isArray(v) ? (v.filter((x) => typeof x === "object" && x !== null) as Record<string, unknown>[]) : [];
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const size = (v: unknown, d: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, num(v, d)));
  const view = (typeof attrs.view === "object" && attrs.view !== null ? attrs.view : {}) as Record<string, unknown>;
  const range = (lo: unknown, hi: unknown, dlo: number, dhi: number): [number, number] => {
    const a = num(lo, dlo);
    const b = num(hi, dhi);
    return b > a ? [a, b] : [dlo, dhi];
  };
  const [xmin, xmax] = range(view.xmin, view.xmax, DEFAULT_VIEW.xmin, DEFAULT_VIEW.xmax);
  const [ymin, ymax] = range(view.ymin, view.ymax, DEFAULT_VIEW.ymin, DEFAULT_VIEW.ymax);
  const out: GraphView = { xmin, xmax, ymin, ymax, grid: typeof view.grid === "boolean" ? view.grid : DEFAULT_VIEW.grid };
  if (view.equal === true) out.equal = true;
  if (typeof view.pi === "boolean") out.pi = view.pi;
  if (typeof view.xlabel === "string" && view.xlabel) out.xlabel = view.xlabel;
  if (typeof view.ylabel === "string" && view.ylabel) out.ylabel = view.ylabel;
  if (view.manual === true) out.manual = true;
  return {
    expressions: objects(attrs.expressions).map((e, i) => ({
      id: typeof e.id === "string" ? e.id : `e${i}`,
      latex: typeof e.latex === "string" ? e.latex : "",
      color: SERIES.includes(e.color as Series) ? (e.color as Series) : SERIES[i % SERIES.length]!,
      source: typeof e.source === "string" ? e.source : null,
    })),
    variables: objects(attrs.variables)
      .filter((v) => typeof v.name === "string")
      .map((v) => {
        const d = defaultVariable(v.name as string);
        return { name: d.name, value: num(v.value, d.value), min: num(v.min, d.min), max: num(v.max, d.max) };
      }),
    view: out,
    width: size(attrs.width, DEFAULT_SIZE.width, SIZE_LIMITS.width),
    height: size(attrs.height, DEFAULT_SIZE.height, SIZE_LIMITS.height),
  };
}

/** The first series color no expression is using. */
export function nextColor(expressions: readonly { color: Series }[]): Series {
  const used = new Set(expressions.map((e) => e.color));
  return SERIES.find((c) => !used.has(c)) ?? SERIES[expressions.length % SERIES.length]!;
}
