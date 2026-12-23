// Reads one graph expression as something to draw. evaluate.ts turns a single
// piece of LaTeX into numbers; this layer decides what the whole line means:
// y = f(x), a vertical line x = 3, points, a parametric pair, a shaded
// inequality, a polar curve, a restriction like 0 < x < 5 after a comma, and
// f(x) = … defined in one expression and used in another. Pure.
import { GraphParseError, compile, toPlottable, type Env } from "./evaluate";

export type Value = (env: Env) => number;
/** A function of the running variable (x, y, θ or t) and the sliders. */
export type Curve = (env: Env, at: number) => number;

export interface Bound {
  lo?: Value;
  hi?: Value;
}

export type Item = {
  /** Free letters that become sliders. */
  params: string[];
  domain: Bound;
} & (
  | { type: "fx"; fn: Curve; axis: string } // y = f(x); axis is the letter along the bottom
  | { type: "fy"; fn: Curve } // x = g(y), including a vertical line
  | { type: "polar"; fn: Curve }
  | { type: "param"; x: Curve; y: Curve }
  | { type: "points"; points: { x: Value; y: Value }[] }
  | { type: "shade"; of: "fx" | "fy"; fn: Curve; above: boolean; strict: boolean }
);

/** A function defined by one expression, like f(x) = x². */
export interface Definition {
  body: string;
}
export type Definitions = ReadonlyMap<string, Definition>;

/** Remove spacing commands and spell the comparison signs one way. */
function tidy(latex: string): string {
  return latex
    // MathLive may write \frac12 or \sqrt2; give each part its braces.
    .replace(/(\\[dt]?frac)\s*(\d|[a-zA-Z])\s*(\d|[a-zA-Z])/g, "$1{$2}{$3}")
    .replace(/(\\[dt]?frac)\s*(\d|[a-zA-Z])\s*(?=\{)/g, "$1{$2}")
    .replace(/(\\[dt]?frac\{[^{}]*\})\s*(\d|[a-zA-Z])/g, "$1{$2}")
    .replace(/\\sqrt\s*(\d|[a-zA-Z])/g, "\\sqrt{$1}")
    .replace(/\\[,;:! ]/g, "")
    .replace(/\\(?:quad|qquad)(?![a-zA-Z])/g, "")
    .replace(/\\leq?(?![a-zA-Z])|≤|<=/g, "≤")
    .replace(/\\geq?(?![a-zA-Z])|≥|>=/g, "≥")
    .replace(/\\lt(?![a-zA-Z])/g, "<")
    .replace(/\\gt(?![a-zA-Z])/g, ">")
    .replace(/\\(?:lbrace)(?![a-zA-Z])/g, "\\{")
    .replace(/\\(?:rbrace)(?![a-zA-Z])/g, "\\}")
    .trim();
}

/** Split at any of the separator characters that sit outside every bracket. */
function splitTop(s: string, separators: string): { parts: string[]; seps: string[] } {
  const parts: string[] = [];
  const seps: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if ("({[".includes(c)) depth++;
    else if (")}]".includes(c)) depth--;
    else if (depth === 0 && separators.includes(c)) {
      parts.push(s.slice(start, i));
      seps.push(c);
      start = i + 1;
    }
  }
  parts.push(s.slice(start));
  return { parts: parts.map((p) => p.trim()), seps };
}

/** The inside of a part that is one bracketed pair, like (2, 3); null otherwise. */
function tuple(part: string): [string, string] | null {
  const s = part.replace(/\\left|\\right/g, "").trim();
  if (!s.startsWith("(") || !s.endsWith(")")) return null;
  const { parts } = splitTop(s.slice(1, -1), ",");
  return parts.length === 2 && parts[0] && parts[1] ? [parts[0], parts[1]] : null;
}

const bare = (s: string) => s.replace(/\\left|\\right|\s/g, "");

/** f(x) = … : the name and body, so other expressions can use f. */
export function definitionOf(latex: string): [string, Definition] | null {
  const main = splitTop(tidy(latex), ",").parts[0] ?? "";
  const { parts } = splitTop(main, "=");
  const m = /^([a-zA-Z])\(x\)$/.exec(bare(parts[0] ?? ""));
  return parts.length === 2 && m && !"rxy".includes(m[1]!) ? [m[1]!, { body: parts[1]! }] : null;
}

/** One side of an equation as numbers, with any f(…) it uses filled in. */
interface Side {
  fn: Value;
  params: string[];
  polar: boolean;
  /** Does it read this letter? */
  uses(name: string): boolean;
}

function side(latex: string, defs: Definitions, seen: readonly string[] = []): Side {
  const refs: { id: string; def: Side; arg: Side }[] = [];
  let rest = latex;
  for (const [name, def] of defs) {
    for (;;) {
      const m = new RegExp(`(^|[^a-zA-Z\\\\_])${name}(\\\\left)?\\(`).exec(rest);
      if (!m) break;
      if (seen.includes(name)) throw new GraphParseError(`${name}(x) is defined using itself.`);
      const start = m.index + m[1]!.length;
      let depth = 1;
      let end = m.index + m[0].length;
      for (; end < rest.length && depth > 0; end++) {
        if (rest[end] === "(") depth++;
        else if (rest[end] === ")") depth--;
      }
      if (depth > 0) throw new GraphParseError("A ) is missing.");
      const inner = rest.slice(m.index + m[0].length, end - 1).replace(/\\right$/, "");
      const id = `Z_{q${refs.length}}`;
      refs.push({ id: `Z_q${refs.length}`, def: side(def.body, defs, [...seen, name]), arg: side(inner, defs, seen) });
      rest = `${rest.slice(0, start)}${id}${rest.slice(end)}`;
    }
  }
  const p = toPlottable(rest);
  // Every letter it reads. toPlottable knows whether an e is Euler's number or a slider.
  const names = compile(rest).names;
  if (!p.parameters.includes("e")) names.delete("e");
  names.delete("pi");
  const params = new Set([...names].filter((n) => !n.startsWith("Z_q")));
  for (const r of refs) {
    r.arg.params.forEach((n) => params.add(n));
    r.def.params.filter((n) => n !== "x").forEach((n) => params.add(n));
  }
  const fn: Value = refs.length
    ? (env) => {
        const full: Record<string, number> = { ...env };
        for (const r of refs) full[r.id] = r.def.fn({ ...env, x: r.arg.fn(env) });
        return p.fn(full);
      }
    : p.fn;
  return { fn, params: [...params].sort(), polar: p.kind === "polar", uses: (n) => params.has(n) };
}

const sliders = (running: string, ...sides: Side[]) => [...new Set(sides.flatMap((s) => s.params))].filter((n) => n !== running).sort();
const along =
  (s: Side, name: string): Curve =>
  (env, at) =>
    s.fn({ ...env, [name]: at });

interface Limit {
  name: string;
  bound: Bound;
  params: string[];
}

/** "0 < x < 5", "x ≥ 0" …: which variable, and its bounds. */
function restriction(part: string, defs: Definitions): Limit {
  const s = part.replace(/\\left|\\right/g, "").replace(/^\\\{|\\\}$/g, "");
  const { parts, seps } = splitTop(s, "<>≤≥");
  const at = parts.findIndex((p) => /^([a-z]|\\theta)$/.test(bare(p)));
  const bad = new GraphParseError("After a comma, write a range like 0 < x < 5.");
  if (at < 0 || seps.length === 0 || seps.length > 2 || (seps.length === 2 && at !== 1)) throw bad;
  const name = bare(parts[at]!).replace("\\theta", "theta");
  const bound: Bound = {};
  const params: string[] = [];
  seps.forEach((op, i) => {
    const otherIndex = i === at ? i + 1 : i;
    const other = side(parts[otherIndex] ?? "", defs);
    params.push(...other.params);
    // Is the number on the small side of the sign?
    const less = op === "<" || op === "≤";
    const isLower = otherIndex < at ? less : !less;
    bound[isLower ? "lo" : "hi"] = other.fn;
  });
  return { name, bound, params };
}

/**
 * Sort the ranges after the commas. A range on the letter the curve runs along
 * is where it's drawn; one on the other axis (y = x², y < 4) hides the rest.
 */
function applyLimits(limits: readonly Limit[], running: string, other: string | null, curve: Curve): { fn: Curve; domain: Bound } {
  const domain: Bound = {};
  const kept: Bound = {};
  const shown = running === "theta" ? "θ" : running;
  for (const l of limits) {
    if (l.name === running) Object.assign(domain, l.bound);
    else if (l.name === other) Object.assign(kept, l.bound);
    else throw new GraphParseError(`This one runs along ${shown}. Write a range like 0 < ${shown} < 5.`);
  }
  const { lo, hi } = kept;
  if (!lo && !hi) return { fn: curve, domain };
  const fn: Curve = (env, at) => {
    const v = curve(env, at);
    return (lo && v < lo(env)) || (hi && v > hi(env)) ? NaN : v;
  };
  return { fn, domain };
}

/** Read one expression. Throws GraphParseError with a plain message. */
export function parseItem(latex: string, defs: Definitions = new Map()): Item {
  const whole = tidy(latex);
  if (!whole) throw new GraphParseError("The formula is empty.");
  const commas = splitTop(whole, ",").parts;

  // Points, or a parametric pair when it uses t.
  const first = tuple(commas[0]!);
  if (first) {
    const tuples = commas.map(tuple);
    const pairs = tuples.filter((t): t is [string, string] => t !== null).map(([a, b]) => [side(a, defs), side(b, defs)] as const);
    const [a, b] = pairs[0]!;
    if (a.uses("t") || b.uses("t")) {
      const limits = commas.slice(1).map((p) => restriction(p, defs));
      const { domain } = applyLimits(limits, "t", null, () => 0);
      const params = [...new Set([...sliders("t", a, b), ...limits.flatMap((l) => l.params)])];
      return { type: "param", x: along(a, "t"), y: along(b, "t"), domain, params };
    }
    if (pairs.length !== commas.length) throw new GraphParseError("Write points like (1, 2), (3, 4).");
    return {
      type: "points",
      points: pairs.map(([x, y]) => ({ x: x.fn, y: y.fn })),
      params: sliders("", ...pairs.flat()),
      domain: {},
    };
  }

  const limits = commas.slice(1).map((p) => restriction(p, defs));
  const extra = limits.flatMap((l) => l.params);
  const withParams = (params: string[]) => [...new Set([...params, ...extra])].sort();

  const { parts, seps } = splitTop(commas[0]!, "=<>≤≥");
  if (parts.some((p) => !p) && !(parts.length === 2 && !parts[1])) throw new GraphParseError("Something is missing next to the = sign.");

  const compare = seps.find((s) => s !== "=");
  if (compare) {
    const left = bare(parts[0]!);
    const right = bare(parts[1] ?? "");
    const flipped = right === "y" || right === "x";
    const name = flipped ? right : left;
    if (parts.length !== 2 || (name !== "y" && name !== "x")) throw new GraphParseError("horse shades y > … or x > … only.");
    const other = side(parts[flipped ? 0 : 1]!, defs);
    if (other.uses(name)) throw new GraphParseError("horse shades y > … or x > … only.");
    const greater = compare === ">" || compare === "≥";
    const running = name === "y" ? "x" : "y";
    return {
      type: "shade",
      of: name === "y" ? "fx" : "fy",
      ...applyLimits(limits, running, null, along(other, running)),
      above: flipped ? !greater : greater,
      strict: compare === "<" || compare === ">",
      params: withParams(sliders(running, other)),
    };
  }

  const filled = parts.filter((p) => p !== "");
  const lhs = filled.length > 1 ? bare(filled[0]!) : "";
  const rhs = side(filled[filled.length - 1] ?? "", defs);

  if (lhs === "x" && !rhs.uses("x") && !rhs.polar) {
    return { type: "fy", ...applyLimits(limits, "y", "x", along(rhs, "y")), params: withParams(sliders("y", rhs)) };
  }
  if (/^r(\(\\theta\))?$/.test(lhs) || (rhs.polar && !lhs.startsWith("y"))) {
    return { type: "polar", ...applyLimits(limits, "theta", "r", along(rhs, "theta")), params: withParams(sliders("theta", rhs)) };
  }
  // A physics formula with no x, like K = ½mv²: put one of its letters along the bottom.
  let axis = "x";
  const physics = /^(\\[a-zA-Z]+|[a-zA-Z])(_(\{[^{}]*\}|\w))?$/.test(lhs) && !/^[xyr]$/.test(lhs);
  if (physics && !rhs.uses("x")) {
    const letters = rhs.params.filter((n) => n !== "e" && n !== "theta");
    axis = ["t", "v", "r", "d", "n"].find((n) => letters.includes(n)) ?? letters[0] ?? "x";
  }
  return { type: "fx", ...applyLimits(limits, axis, "y", along(rhs, axis)), axis, params: withParams(sliders(axis, rhs)) };
}

export interface Parsed {
  item: Item | null;
  /** Why it can't be drawn, in plain words; null if it can, or if it's empty. */
  error: string | null;
}

/** Read every expression of a graph, sharing f(x) = … between them. */
export function parseAll(latexes: readonly string[]): Parsed[] {
  const defs = new Map<string, Definition>();
  for (const l of latexes) {
    const d = definitionOf(l);
    if (d) defs.set(d[0], d[1]);
  }
  return latexes.map((latex) => {
    if (!latex.trim()) return { item: null, error: null };
    try {
      return { item: parseItem(latex, defs), error: null };
    } catch (err) {
      return { item: null, error: err instanceof GraphParseError ? err.message : "This formula can't be graphed." };
    }
  });
}

/** Every slider letter any expression needs. */
export function parameterNames(parsed: readonly Parsed[]): string[] {
  return [...new Set(parsed.flatMap((p) => p.item?.params ?? []))].sort();
}

/** "polar" when every curve is polar (the graph then fits itself). */
export function isPolar(parsed: readonly Parsed[]): boolean {
  const curves = parsed.flatMap((p) => (p.item && p.item.type !== "points" ? [p.item.type] : []));
  return curves.length > 0 && curves.every((t) => t === "polar");
}
