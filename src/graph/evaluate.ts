// Turns a formula's LaTeX (as MathLive writes it) into something a graph can
// evaluate: tokens.ts cuts it up, parse.ts makes a tree, and this file turns
// the tree into closures. Nothing is ever passed to eval(), and a closure is
// cheap enough to call for every point of every curve.
//
// Units in a graph are just their factor to SI (30 unit deg is π/6); the
// scratch pane checks them properly (src/scratch/quantity.ts).
import { binomial, derivative, doubleFactorial, factorial, gcd, integrate } from "./numerics";
import { freeNames, parse, type Node } from "./parse";
import { GraphParseError, tokenize } from "./tokens";

export { GraphParseError, tokenize };

export type Env = Readonly<Record<string, number>>;
export type Fn = (env: Env) => number;

export const FUNCTIONS: Record<string, (...x: number[]) => number> = {
  sin: (x) => sin(x!),
  cos: (x) => cos(x!),
  // Where the bottom is 0 these have no value: Infinity, which both graphs and scratch know what to do with.
  tan: (x) => sin(x!) / Math.abs(cos(x!)) * Math.sign(cos(x!) || 1),
  sec: (x) => 1 / cos(x!),
  csc: (x) => 1 / sin(x!),
  cot: (x) => cos(x!) / sin(x!),
  arcsin: (x) => Math.asin(x!),
  arccos: (x) => Math.acos(x!),
  arctan: (x) => Math.atan(x!),
  arcsec: (x) => Math.acos(1 / x!),
  arccsc: (x) => Math.asin(1 / x!),
  arccot: (x) => Math.PI / 2 - Math.atan(x!),
  sinh: (x) => Math.sinh(x!),
  cosh: (x) => Math.cosh(x!),
  tanh: (x) => Math.tanh(x!),
  arsinh: (x) => Math.asinh(x!),
  arcosh: (x) => Math.acosh(x!),
  artanh: (x) => Math.atanh(x!),
  ln: (x) => Math.log(x!),
  log: (x) => Math.log10(x!),
  lg: (x) => Math.log10(x!),
  exp: (x) => Math.exp(x!),
  abs: (x) => Math.abs(x!),
  max: (...x) => Math.max(...x),
  min: (...x) => Math.min(...x),
  gcd: (...x) => x.reduce(gcd),
};

/** sin(π) should be 0, not 1.2e-16. How far off a multiple of π is grows with x; a tiny x is left alone. */
function clean(v: number, x: number): number {
  return Math.abs(x) > 1 && Math.abs(v) < 2.5e-16 * Math.max(4, Math.abs(x)) ? 0 : v;
}
const sin = (x: number) => clean(Math.sin(x), x);
const cos = (x: number) => clean(Math.cos(x), x);

/** A root that keeps odd roots of negative numbers real (∛−8 = −2). */
export function root(x: number, n: number): number {
  if (n === 2) return Math.sqrt(x);
  if (x < 0 && Number.isInteger(n) && Math.abs(n % 2) === 1) return -Math.pow(-x, 1 / n);
  return Math.pow(x, 1 / n);
}

export const MAX_TERMS = 100_000;

export function toClosure(n: Node): Fn {
  switch (n.t) {
    case "num": {
      const v = n.v;
      return () => v;
    }
    case "var": {
      const name = n.name;
      if (name === "pi") return () => Math.PI;
      return (e) => e[name] ?? (name === "e" ? Math.E : NaN);
    }
    case "neg": {
      const a = toClosure(n.a);
      return (e) => -a(e);
    }
    case "bin": {
      const a = toClosure(n.a);
      const b = toClosure(n.b);
      switch (n.op) {
        case "+":
          return (e) => a(e) + b(e);
        case "-":
          return (e) => a(e) - b(e);
        case "*":
          return (e) => a(e) * b(e);
        case "/":
          return (e) => a(e) / b(e);
        case "^":
          return (e) => Math.pow(a(e), b(e));
      }
      break;
    }
    case "fn": {
      const f = FUNCTIONS[n.name]!;
      const args = n.args.map(toClosure);
      const one = args[0]!;
      const call: Fn = args.length === 1 ? (e) => f(one(e)) : (e) => f(...args.map((a) => a(e)));
      if (!n.pow) return call;
      const pow = toClosure(n.pow);
      return (e) => Math.pow(call(e), pow(e));
    }
    case "log": {
      const base = toClosure(n.base);
      const arg = toClosure(n.arg);
      return (e) => Math.log(arg(e)) / Math.log(base(e));
    }
    case "root": {
      const x = toClosure(n.x);
      const k = toClosure(n.n);
      return (e) => root(x(e), k(e));
    }
    case "wrap": {
      const a = toClosure(n.a);
      const f = n.kind === "abs" ? Math.abs : n.kind === "floor" ? Math.floor : Math.ceil;
      return (e) => f(a(e));
    }
    case "fact": {
      const a = toClosure(n.a);
      const f = n.double ? doubleFactorial : factorial;
      return (e) => f(a(e));
    }
    case "degrees": {
      const a = toClosure(n.a);
      return (e) => (a(e) * Math.PI) / 180;
    }
    case "binom": {
      const top = toClosure(n.n);
      const k = toClosure(n.k);
      return (e) => binomial(top(e), k(e));
    }
    case "repeat": {
      const from = toClosure(n.from);
      const to = toClosure(n.to);
      const body = toClosure(n.body);
      const product = n.kind === "prod";
      return (e) => {
        const a = from(e);
        const b = to(e);
        if (!Number.isInteger(a) || !Number.isInteger(b) || b - a > MAX_TERMS) return NaN;
        const local: Record<string, number> = { ...e };
        let out = product ? 1 : 0;
        for (let i = a; i <= b; i++) {
          local[n.v] = i;
          out = product ? out * body(local) : out + body(local);
        }
        return out;
      };
    }
    case "int":
    case "deriv": {
      const body = toClosure(n.body);
      const v = n.v;
      const from = n.t === "int" ? toClosure(n.from) : null;
      const to = n.t === "int" ? toClosure(n.to) : null;
      return (e) => {
        const local: Record<string, number> = { ...e };
        const f = (x: number) => {
          local[v] = x;
          return body(local);
        };
        return from && to ? integrate(f, from(e), to(e)) : derivative(f, e[v] ?? NaN);
      };
    }
    case "unit": {
      const k = n.unit.factor;
      return () => k;
    }
    case "call":
      break;
  }
  return () => NaN;
}

/** What a compiled expression needs and does. */
export interface Compiled {
  fn: Fn;
  /** Every variable name it reads (not counting \pi). */
  names: Set<string>;
}

/** Compile a LaTeX expression (no "="). Throws GraphParseError with a plain message. */
export function compile(latex: string): Compiled {
  const node = parse(latex);
  return { fn: toClosure(node), names: freeNames(node) };
}

// ---------- Equations ----------

export type GraphKind = "cartesian" | "polar";

/** A formula read as something to plot. */
export interface Plottable {
  kind: GraphKind;
  /** The variable it runs over: "x" for y = f(x), "theta" for r = f(θ). */
  independent: "x" | "theta";
  /** The right-hand side. */
  fn: Fn;
  /** The free variables (sliders): every name except the independent one, e and pi. */
  parameters: string[];
}

/**
 * Read a formula as a plot: "y = …", "f(x) = …", "r = …", "r(θ) = …" or a bare
 * expression. Polar when the left side is r, or when it uses θ and not x.
 */
export function toPlottable(latex: string): Plottable {
  const parts = splitEquals(latex);
  const rhs = parts.length > 1 ? parts[parts.length - 1]! : parts[0]!;
  const lhs = parts.length > 1 ? parts[0]!.replace(/\\left|\\right|\s/g, "") : "";
  const c = compile(rhs);
  const polarLhs = /^r(\(\\theta\))?$/.test(lhs);
  const usesTheta = c.names.has("theta");
  const usesX = c.names.has("x");
  const kind: GraphKind = polarLhs || (usesTheta && !usesX) ? "polar" : "cartesian";
  const independent = kind === "polar" ? "theta" : "x";
  const parameters = [...c.names].filter((n) => n !== independent && n !== "e" && n !== "pi").sort();
  // e is Euler's number unless it's given a value as a variable (eccentricity in r = a(1−e²)/(1+e cos θ)).
  if (c.names.has("e") && looksLikeVariableE(rhs)) parameters.push("e");
  return { kind, independent, fn: c.fn, parameters: [...new Set(parameters)].sort() };
}

/** e is a variable unless it's raised to a power (e^x). */
function looksLikeVariableE(latex: string): boolean {
  return /(^|[^\\a-zA-Z])e(?!\s*\^)/.test(latex.replace(/\\[a-zA-Z]+/g, " "));
}

/** Split at top-level "=" signs (not inside braces or brackets). */
export function splitEquals(latex: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < latex.length; i++) {
    const c = latex[i];
    if (c === "{" || c === "(") depth++;
    else if (c === "}" || c === ")") depth--;
    else if (c === "=" && depth === 0) {
      parts.push(latex.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(latex.slice(start));
  return parts.map((p) => p.trim()).filter((p) => p !== "");
}
