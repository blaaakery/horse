// Everything about one graph that can be worked out without drawing it: what
// each expression is, the window to show, and the lines, shading and points
// inside it. svg.ts draws this; the trace reads it. Pure.
import type { Env } from "./evaluate";
import { limits } from "./fit";
import { defaultVariable, type GraphAttrs, type GraphVariable, type Series } from "./graphModel";
import { isPolar, parameterNames, parseAll, type Item } from "./expression";
import { equalScale, fitPolar, type Viewport } from "./plot";
import { sample, type Point } from "./sample";

export const PX_PER_INCH = 96;

export interface Expression {
  id: string;
  latex: string;
  color: Series;
}

export interface Drawn {
  id: string;
  latex: string;
  color: Series;
  item: Item;
  /** The curve (or a shaded region's edge), in the formula's numbers. */
  lines: Point[][];
  points: Point[];
}

export interface Scene {
  width: number;
  height: number;
  view: Viewport;
  polar: boolean;
  env: Env;
  variables: GraphVariable[];
  series: Drawn[];
  errors: { id: string; message: string }[];
  /** The letter along the bottom, when it isn't x. */
  axis: string | null;
}

/** The sliders a graph needs, with stored values where there are some. */
export function variablesOf(names: readonly string[], stored: readonly GraphVariable[]): GraphVariable[] {
  return names.map((n) => stored.find((v) => v.name === n) ?? defaultVariable(n));
}

export const envOf = (variables: readonly GraphVariable[]): Env => Object.fromEntries(variables.map((v) => [v.name, v.value]));

/** Lines for one item inside a window. */
function trace(item: Item, env: Env, view: Viewport, width: number, height: number): Point[][] {
  const [lo, hi] = limits(item, env);
  if (item.type === "points") return [];
  if (item.type === "polar" || item.type === "param") {
    const from = Number.isFinite(lo) ? lo : 0;
    const to = Number.isFinite(hi) ? hi : from + 2 * Math.PI;
    if (!(to > from)) return [];
    const at =
      item.type === "param"
        ? (t: number): Point => [item.x(env, t), item.y(env, t)]
        : (t: number): Point => {
            const r = item.fn(env, t);
            return [r * Math.cos(t), r * Math.sin(t)];
          };
    return sample(at, from, to, view, width, height, 720);
  }
  const across = item.type === "fx" || (item.type === "shade" && item.of === "fx");
  const from = Math.max(lo, across ? view.xmin : view.ymin);
  const to = Math.min(hi, across ? view.xmax : view.ymax);
  if (!(to > from)) return [];
  const size = across ? width : height;
  const steps = Math.ceil(((to - from) / (across ? view.xmax - view.xmin : view.ymax - view.ymin)) * size * 2) + 1;
  const fn = item.fn;
  const at = across ? (t: number): Point => [t, fn(env, t)] : (t: number): Point => [fn(env, t), t];
  return sample(at, from, to, view, width, height, steps);
}

export function buildScene(graph: GraphAttrs, latex: readonly Expression[]): Scene {
  const width = Math.round(graph.width * PX_PER_INCH);
  const height = Math.round(graph.height * PX_PER_INCH);
  const parsed = parseAll(latex.map((e) => e.latex));
  const variables = variablesOf(parameterNames(parsed), graph.variables);
  const env = envOf(variables);
  const polar = isPolar(parsed);

  let view: Viewport = graph.view;
  if (polar && !graph.view.manual) {
    // Once round, generously, then size the window to it.
    const rough = parsed.flatMap((p) => (p.item ? trace(p.item, env, graph.view, width, height) : []));
    view = fitPolar(rough, width / height);
  } else if (graph.view.equal) {
    view = equalScale(graph.view, width, height);
  }

  const series: Drawn[] = [];
  const errors: Scene["errors"] = [];
  let axis: string | null = null;
  parsed.forEach((p, i) => {
    const e = latex[i]!;
    if (p.error) errors.push({ id: e.id, message: p.error });
    if (!p.item) return;
    if (p.item.type === "fx" && p.item.axis !== "x") axis = p.item.axis;
    const points: Point[] =
      p.item.type === "points"
        ? p.item.points.map((q): Point => [q.x(env), q.y(env)]).filter((q) => q.every(Number.isFinite))
        : [];
    series.push({ ...e, item: p.item, lines: trace(p.item, env, view, width, height), points });
  });
  return { width, height, view, polar, env, variables, series, errors, axis };
}
