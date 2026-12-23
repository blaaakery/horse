// "plot −GM/r, r ∈ [a, b]": the small graph under a scratch line, and the
// same graph as a block for the page.
import { toClosure } from "../graph/evaluate";
import { DEFAULT_SIZE, newId, type GraphAttrs } from "../graph/graphModel";
import { freeNames } from "../graph/parse";
import type { Point } from "../graph/plot";
import type { Token } from "../graph/tokens";
import { inlineCalls, renameNames, splitCommas } from "./latex";
import { CalcError, evaluate, keep, missing, showName } from "./quantity";
import { readTokens, type Sheet } from "./sheet";

export interface Plot {
  /** The letter it runs over, and where from and to. */
  variable: string;
  from: number;
  to: number;
  ymin: number;
  ymax: number;
  /** y at evenly spaced x (NaN where there's none). */
  points: Point[];
  /** The graph block to put on the page; null if the page's graphs can't draw it. */
  graph: GraphAttrs | null;
}

const SAMPLES = 300;
const PREFIX = /^(?:\\[,;: ]|\s)*(?:p\s*l\s*o\s*t|\\(?:operatorname|mathrm|text)\{plot\})/;

export function isPlot(t: Token[]): boolean {
  return "plot".split("").every((c, i) => t[i]?.k === "name" && t[i].v === c);
}

export function makePlot(latex: string, sheet: Sheet): Plot {
  const body = latex.replace(PREFIX, "").replace(/^\\[,;: ]/, "");
  const { parts, nested } = splitCommas(body);
  if (nested) throw new CalcError("The comma is inside a fraction or root. Press space to get out of it first.");
  if (parts.length > 2) throw new CalcError("Write it like plot x², x ∈ [0, 5].");
  const sides = parts[0]!.split("=");
  const source = sides[sides.length - 1]!.trim();
  if (!source) throw new CalcError("Say what to plot, like plot x².");
  const node = sheet.parse(readTokens(source));
  const range = parts[1] ? readRange(parts[1], sheet) : null;

  const names = freeNames(node);
  const unset = [...names].filter((n) => !sheet.vars.has(n) && n !== "e");
  const variable =
    range?.variable ?? (names.has("x") ? "x" : names.has("theta") ? "theta" : (unset[0] ?? "x"));
  const lacking = unset.find((n) => n !== variable);
  if (lacking) throw missing(lacking);
  const from = range?.from ?? -10;
  const to = range?.to ?? 10;
  if (!(to > from) || !Number.isFinite(to - from)) throw new CalcError("The range has to go from a smaller number to a bigger one.");

  const c = sheet.context(node);
  // A point with no value (1/x at 0) is a gap; no value anywhere is the problem.
  let problem: CalcError | null = null;
  const at = (x: number): number => {
    try {
      return evaluate(node, c, new Map([[variable, { v: x, d: null }]])).v;
    } catch (err) {
      if (!(err instanceof CalcError)) throw err;
      problem = err;
      return NaN;
    }
  };
  const points: Point[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const x = from + ((to - from) * i) / SAMPLES;
    points.push([x, at(x)]);
  }
  if (problem && !points.some((p) => Number.isFinite(p[1]))) throw problem;
  const { ymin, ymax } = fit(points);
  return { variable, from, to, ymin, ymax, points, graph: graphFor(source, variable, { xmin: from, xmax: to, ymin, ymax }, sheet) };
}

/** "r \in [a, b]", typed with elem (∈) or just the letters in. */
function readRange(latex: string, sheet: Sheet): { variable: string; from: number; to: number } {
  const bad = () => new CalcError(`Write the range like x ∈ [0, 5]. “elem” types ∈.`);
  const m = /^(.+?)(?:\\in(?![A-Za-z])|∈|in(?=\s*(?:\\left|\\lbrack|\\lparen|\[|\()))\s*(.+)$/.exec(latex.trim());
  if (!m) throw bad();
  const name = readTokens(m[1]!);
  const variable = sheet.parse(name);
  if (variable.t !== "var") throw bad();
  const inner = m[2]!
    .trim()
    .replace(/^(?:\\left)?\s*(?:\\lbrack|\\lparen|\[|\()/, "")
    .replace(/(?:\\right)?\s*(?:\\rbrack|\\rparen|\]|\))$/, "");
  const ends = splitCommas(inner).parts;
  if (ends.length !== 2) throw bad();
  const [from, to] = ends.map((e) => {
    const node = sheet.parse(readTokens(e));
    return evaluate(node, sheet.context(node)).v;
  });
  return { variable: variable.name, from: from!, to: to! };
}

/** Room for every point, unless a few shoot off (an asymptote): then room for the rest. */
export function fit(points: readonly Point[]): { ymin: number; ymax: number } {
  const ys = points.map((p) => p[1]).filter(Number.isFinite);
  if (ys.length === 0) throw new CalcError("There's nothing to draw in that range. Try another range.");
  ys.sort((a, b) => a - b);
  let lo = ys[0]!;
  let hi = ys[ys.length - 1]!;
  const near = ys[Math.floor(ys.length * 0.05)]!;
  const far = ys[Math.floor((ys.length - 1) * 0.95)]!;
  if (far > near && hi - lo > 6 * (far - near)) {
    lo = near - (far - near);
    hi = far + (far - near);
  }
  if (hi - lo <= 1e-12 * Math.max(Math.abs(hi), Math.abs(lo))) {
    const pad = Math.abs(lo) * 0.1 || 1;
    return { ymin: lo - pad, ymax: hi + pad };
  }
  const pad = (hi - lo) * 0.05;
  return { ymin: lo - pad, ymax: hi + pad };
}

/** The page's graphs run along x, take other letters as sliders, and don't know scratch functions. */
function graphFor(
  source: string,
  variable: string,
  view: { xmin: number; xmax: number; ymin: number; ymax: number },
  sheet: Sheet,
): GraphAttrs | null {
  const inlined = inlineCalls(source, sheet.functions);
  if (inlined === null) return null;
  const map: Record<string, string> = {};
  if (variable !== "x") {
    map[variable] = "x";
    // An x that was something else becomes its number.
    const x = sheet.vars.get("x");
    if (x) map.x = `\\left(${x.v}\\right)`;
  }
  const latex = renameNames(inlined, map);
  let names: Set<string>;
  try {
    names = freeNames(toNode(latex));
  } catch {
    return null;
  }
  // toClosure also checks the page can draw it.
  toClosure(toNode(latex));
  const variables = [...names]
    .filter((n) => n !== "x" && (n !== "e" || sheet.vars.has("e")))
    .sort()
    .map((name) => {
      const value = sheet.vars.get(name)?.v;
      if (value === undefined) throw new CalcError(`${keep(showName(name))} isn't set yet.`);
      return { name, value, min: value > 0 ? 0 : value < 0 ? 2 * value : -10, max: value > 0 ? 2 * value : value < 0 ? 0 : 10 };
    });
  return {
    expressions: [{ id: newId(), latex: `y=${latex}`, color: "l1", source: null }],
    variables,
    view: { ...view, grid: true },
    width: DEFAULT_SIZE.width,
    height: DEFAULT_SIZE.height,
  };

  function toNode(s: string) {
    return sheet.parse(readTokens(s));
  }
}
