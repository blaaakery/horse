// Works out a formula's tree with units. A quantity is a number in SI plus its
// powers of the base units, or "no unit said" (dims null).
//
// The rule for numbers without units (DECISIONS: units in scratch):
//  - a number typed in a line (2, 0.5, π) is a plain number;
//  - a value you set without a unit (r = 6.4e6) has no unit *said*. If the
//    line has a unit typed in it, it counts as a plain number. Otherwise an
//    answer it's multiplied into shows no unit, rather than a wrong one. Added
//    to something with a unit, it's taken to be in that unit.
import { MAX_TERMS, FUNCTIONS, root } from "../graph/evaluate";
import { binomial, derivative, doubleFactorial, factorial, integrate } from "../graph/numerics";
import { children, type Node } from "../graph/parse";
import { NO_DIMS, addDims, isDimensionless, sameDims, scaleDims, unitText, type Dims } from "../math/units";

export interface Quantity {
  v: number;
  /** null: no unit was said. */
  d: Dims | null;
}

export interface UserFunction {
  params: string[];
  body: Node;
  /** As typed, for putting a graph of it on the page. */
  latex: string;
}

/** A problem with one plain sentence that says what to do. */
export class CalcError extends Error {}

export interface Context {
  vars: ReadonlyMap<string, Quantity>;
  functions: ReadonlyMap<string, UserFunction>;
  /** The line has a unit typed in it. */
  unitsOnLine: boolean;
  /** Set when a value with a unit was read (so a result of "no dimensions" is known to be a plain number). */
  usedUnits: boolean;
  depth: number;
  /** Terms of sums and products still allowed, so no line can hang the app. */
  budget: { terms: number };
}

const GREEK_CHARS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ",
  iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ",
  phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω", Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ",
  Xi: "Ξ", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω", hbar: "ħ", ell: "ℓ",
};

/** A name as you'd write it: theta -> θ, M_odot -> M_⊙. */
export function showName(name: string): string {
  return name
    .split("_")
    .map((p) => (p === "odot" ? "⊙" : p === "oplus" ? "⊕" : (GREEK_CHARS[p] ?? p)))
    .join("_");
}

/** Marks a name or unit inside a message, so the pane keeps its capitals (M is not m). */
export const keep = (s: string): string => `\`${s}\``;

export const missing = (name: string) =>
  new CalcError(`${keep(showName(name))} isn't set yet. Add a line like ${keep(`${showName(name)} = 5`)}.`);

const times = (a: Dims | null, b: Dims | null, sign = 1): Dims | null => (a === null || b === null ? null : addDims(a, b, sign));

/** The units of a sum or a comparison of two quantities, or a complaint. */
function same(a: Quantity, b: Quantity, verb: string): Dims | null {
  if (a.d === null || b.d === null) {
    const other = a.d ?? b.d;
    return other && !isDimensionless(other) ? other : null;
  }
  if (sameDims(a.d, b.d)) return a.d;
  // Zero (and infinity, as a bound) fits any unit.
  if (isDimensionless(a.d) && (a.v === 0 || !Number.isFinite(a.v))) return b.d;
  if (isDimensionless(b.d) && (b.v === 0 || !Number.isFinite(b.v))) return a.d;
  const [x, y] = [unitText(a.d), unitText(b.d)];
  if (!x || !y) throw new CalcError(`You can't ${verb} ${keep(x || y)} and a plain number. Give the number a unit with “unit”.`);
  throw new CalcError(`You can't ${verb} ${keep(x)} and ${keep(y)}.`);
}

function plain(q: Quantity, what: string): number {
  if (q.d && !isDimensionless(q.d)) throw new CalcError(`${what} needs a plain number, not ${keep(unitText(q.d))}.`);
  return q.v;
}

/** A plain result stays "no unit said" only if what went in was. */
const pure = (v: number, q: Quantity): Quantity => ({ v, d: q.d === null ? null : NO_DIMS });

/** Functions that shoot off to infinity in places. */
const POLES = new Set(["tan", "sec", "csc", "cot"]);

const lit = (v: number): Quantity => ({ v, d: NO_DIMS });

export function evaluate(n: Node, c: Context, bound: ReadonlyMap<string, Quantity> = new Map()): Quantity {
  const go = (x: Node) => evaluate(x, c, bound);
  switch (n.t) {
    case "num":
      return lit(n.v);
    case "var": {
      const local = bound.get(n.name);
      if (local) return local;
      if (n.name === "pi") return lit(Math.PI);
      const q = c.vars.get(n.name);
      if (!q) {
        if (n.name === "e") return lit(Math.E);
        throw missing(n.name);
      }
      if (q.d && !isDimensionless(q.d)) c.usedUnits = true;
      return q.d === null && c.unitsOnLine ? lit(q.v) : q;
    }
    case "unit":
      return { v: n.unit.factor, d: n.unit.dims };
    case "neg": {
      const a = go(n.a);
      return { v: -a.v, d: a.d };
    }
    case "bin": {
      const a = go(n.a);
      const b = go(n.b);
      if (n.op === "*") return { v: notTiny(a.v * b.v, a.v !== 0 && b.v !== 0 && bound.size === 0), d: times(a.d, b.d) };
      if (n.op === "/") {
        if (b.v === 0) throw new CalcError("That divides by zero.");
        return { v: a.v / b.v, d: times(a.d, b.d, -1) };
      }
      if (n.op === "^") {
        const q = power(a, b);
        notTiny(q.v, a.v !== 0 && Number.isFinite(b.v) && Number.isFinite(a.v) && bound.size === 0);
        return q;
      }
      const sign = n.op === "+" ? 1 : -1;
      const d = same(a, b, n.op === "+" ? "add" : "subtract");
      const v = a.v + sign * b.v;
      // 0.1 + 0.2 − 0.3 is 0, not 5.6e-17. Whole numbers are exact, so theirs is a real difference.
      const exact = Number.isInteger(a.v) && Number.isInteger(b.v);
      return { v: !exact && Math.abs(v) < 4e-16 * Math.max(Math.abs(a.v), Math.abs(b.v)) ? 0 : v, d };
    }
    case "fn": {
      const args = n.args.map(go);
      let out: Quantity;
      if (n.name === "abs") out = { v: Math.abs(args[0]!.v), d: args[0]!.d };
      else if (n.name === "max" || n.name === "min") {
        const d = args.reduce((acc, q) => ({ v: q.v, d: same(acc, q, "compare") }));
        out = { v: FUNCTIONS[n.name]!(...args.map((q) => q.v)), d: d.d };
      } else {
        const v = FUNCTIONS[n.name]!(...args.map((q) => plain(q, n.name)));
        if (POLES.has(n.name) && Math.abs(v) === Infinity && bound.size === 0) throw new CalcError(`${n.name} has no value there: it divides by zero.`);
        out = pure(v, args[0]!);
      }
      return n.pow ? power(out, go(n.pow)) : out;
    }
    case "log": {
      const base = plain(go(n.base), "log");
      const arg = go(n.arg);
      return pure(Math.log(plain(arg, "log")) / Math.log(base), arg);
    }
    case "root": {
      const x = go(n.x);
      const k = plain(go(n.n), "A root");
      return { v: root(x.v, k), d: x.d && scaleDims(x.d, 1 / k) };
    }
    case "wrap": {
      const a = go(n.a);
      const f = n.kind === "abs" ? Math.abs : n.kind === "floor" ? Math.floor : Math.ceil;
      // ⌊2.5 h⌋ would round in seconds, which nobody means.
      if (n.kind !== "abs") return pure(f(plain(a, "Rounding")), a);
      return { v: f(a.v), d: a.d };
    }
    case "fact": {
      const a = go(n.a);
      const v = (n.double ? doubleFactorial : factorial)(plain(a, "A factorial"));
      // Inside a sum, 1/n! for a big n is as good as 0; on its own, say what's wrong.
      if (v === Infinity && bound.size === 0) throw new CalcError(`${n.double ? "That" : `${keep(`${a.v}!`)}`} is too big to work with.`);
      return pure(v, a);
    }
    case "degrees": {
      const a = go(n.a);
      return pure((plain(a, "°") * Math.PI) / 180, a);
    }
    case "binom": {
      const top = go(n.n);
      return pure(binomial(plain(top, "A binomial"), plain(go(n.k), "A binomial")), top);
    }
    case "repeat":
      return repeat(n, c, bound);
    case "int": {
      const from = go(n.from);
      const to = go(n.to);
      const x = same(from, to, "integrate between");
      const at = (v: number) => evaluate(n.body, c, new Map(bound).set(n.v, { v, d: x }));
      const mid = (from.v + to.v) / 2;
      // The units come from one sample; the middle, or somewhere finite.
      const sample = at(Number.isFinite(mid) ? mid : Number.isFinite(from.v) ? from.v + 1 : Number.isFinite(to.v) ? to.v - 1 : 1);
      const v = integrate((t) => at(t).v, from.v, to.v);
      if (Number.isNaN(v)) throw new CalcError("That integral doesn't settle on a value. Check it, or try other bounds.");
      return { v, d: times(sample.d, x) };
    }
    case "deriv": {
      const x = evaluate({ t: "var", name: n.v }, c, bound);
      const at = (v: number) => evaluate(n.body, c, new Map(bound).set(n.v, { v, d: x.d }));
      const v = derivative((t) => at(t).v, x.v);
      if (Number.isNaN(v)) throw new CalcError(`There's no clear slope at ${keep(`${showName(n.v)} = ${x.v}`)}.`);
      return { v, d: times(at(x.v).d, x.d, -1) };
    }
    case "call": {
      const f = c.functions.get(n.name)!;
      if (n.args.length !== f.params.length) {
        throw new CalcError(`${keep(n.name)} takes ${f.params.length} value${f.params.length === 1 ? "" : "s"}.`);
      }
      if (c.depth > 40) throw new CalcError(`${keep(n.name)} goes round in circles.`);
      const args = n.args.map(go);
      const inner: Context = { ...c, depth: c.depth + 1, unitsOnLine: c.unitsOnLine || hasUnits(f.body, c.functions) };
      const run = (values: Quantity[]) => {
        const out = evaluate(f.body, inner, new Map(f.params.map((p, i) => [p, values[i]!])));
        c.usedUnits ||= inner.usedUnits;
        return out;
      };
      if (!n.prime) return run(args);
      const x = args[0]!;
      const v = derivative((t) => run([{ v: t, d: x.d }]).v, x.v);
      if (Number.isNaN(v)) throw new CalcError("There's no clear slope there.");
      return { v, d: times(run(args).d, x.d, -1) };
    }
  }
}

/** A number too small for a computer turns into 0; say so instead of answering 0. */
function notTiny(v: number, shouldBeSomething: boolean): number {
  if (v === 0 && shouldBeSomething) throw new CalcError("That's too small to work with (under 10⁻³²³).");
  return v;
}

function power(a: Quantity, b: Quantity): Quantity {
  const k = plain(b, "A power");
  return { v: Math.pow(a.v, k), d: a.d && scaleDims(a.d, k) };
}

function repeat(n: Extract<Node, { t: "repeat" }>, c: Context, bound: ReadonlyMap<string, Quantity>): Quantity {
  const word = n.kind === "sum" ? "sum" : "product";
  const from = plain(evaluate(n.from, c, bound), `A ${word}`);
  const to = plain(evaluate(n.to, c, bound), `A ${word}`);
  if (!Number.isInteger(from) || !Number.isInteger(to)) throw new CalcError(`A ${word} counts whole numbers, like i = 1 to 10.`);
  if (to - from >= MAX_TERMS) throw new CalcError(`That ${word} is too long. Keep it under ${MAX_TERMS} terms.`);
  let out: Quantity | null = null;
  for (let i = from; i <= to; i++) {
    if (--c.budget.terms < 0) throw new CalcError("That's too much adding up to work out. Use smaller bounds.");
    const q = evaluate(n.body, c, new Map(bound).set(n.v, lit(i)));
    if (!out) out = q;
    else if (n.kind === "sum") out = { v: out.v + q.v, d: same(out, q, "add") };
    else out = { v: out.v * q.v, d: times(out.d, q.d) };
  }
  return out ?? lit(n.kind === "sum" ? 0 : 1);
}

/** Is a unit typed anywhere in this, including in the functions it uses? */
export function hasUnits(n: Node, functions: ReadonlyMap<string, UserFunction>, seen = new Set<string>()): boolean {
  if (n.t === "unit") return true;
  if (n.t === "call" && !seen.has(n.name)) {
    seen.add(n.name);
    const f = functions.get(n.name);
    if (f && hasUnits(f.body, functions, seen)) return true;
  }
  return children(n).some((c) => hasUnits(c, functions, seen));
}
