// Turns a formula's LaTeX (as MathLive writes it) into something a graph can
// evaluate. horse only plots what its own math fields produce, so this reads
// that subset, not all of LaTeX (D-028):
//   numbers, letters and Greek letters (variables), \pi, e (Euler's number
//   unless it's one of the graph's variables), + − · × / ^ _, \frac, \sqrt,
//   \sqrt[n], ( ) [ ] { } |…|, \left \right, functions (\sin … \ln \log \exp),
//   degrees (^\circ), and implicit multiplication (2x, 2\pi r, a(1−e^2)).
// A function's argument without brackets runs to the next + or − (TeX's own
// habit): \cos\theta and \sin 2x work as you'd expect.
//
// The result is a tree of closures, not generated code, so nothing is ever
// passed to eval().

export type Env = Readonly<Record<string, number>>;
export type Fn = (env: Env) => number;

export class GraphParseError extends Error {}

// ---------- Tokens ----------

type Token =
  | { k: "num"; v: number }
  | { k: "name"; v: string } // a variable: x, \theta -> "theta", v_0 -> "v_0"
  | { k: "fn"; v: string } // \sin, \log …
  | { k: "op"; v: string } // + - * / ^ _ = ! |
  | { k: "open"; v: string } // ( [ {
  | { k: "close"; v: string } // ) ] }
  | { k: "cmd"; v: string }; // \frac \sqrt \pi \circ \infty …

const GREEK = new Set([
  "alpha", "beta", "gamma", "delta", "epsilon", "varepsilon", "zeta", "eta", "theta", "vartheta", "iota", "kappa",
  "lambda", "mu", "nu", "xi", "rho", "varrho", "sigma", "varsigma", "tau", "upsilon", "phi", "varphi", "chi", "psi",
  "omega", "Gamma", "Delta", "Theta", "Lambda", "Xi", "Sigma", "Upsilon", "Phi", "Psi", "Omega",
]);

const FUNCTIONS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sec: (x) => 1 / Math.cos(x),
  csc: (x) => 1 / Math.sin(x),
  cot: (x) => 1 / Math.tan(x),
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  ln: Math.log,
  log: Math.log10,
  lg: Math.log10,
  exp: Math.exp,
  abs: Math.abs,
};

/** Spacing and invisible commands that mean nothing for the value. */
const IGNORED = new Set([",", ";", ":", "!", " ", "quad", "qquad", "displaystyle", "textstyle", "mathrm", "operatorname", "limits"]);

export function tokenize(latex: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const s = latex;
  while (i < s.length) {
    const c = s[i]!;
    if (/\s/.test(c)) {
      i++;
    } else if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j]!)) j++;
      const v = Number(s.slice(i, j));
      if (!Number.isFinite(v)) throw new GraphParseError(`“${s.slice(i, j)}” isn't a number.`);
      out.push({ k: "num", v });
      i = j;
    } else if (/[A-Za-z]/.test(c)) {
      out.push({ k: "name", v: c });
      i++;
    } else if (c === "\\") {
      let j = i + 1;
      if (/[A-Za-z]/.test(s[j] ?? "")) {
        while (j < s.length && /[A-Za-z]/.test(s[j]!)) j++;
      } else {
        j++; // \, \; \{ \| …
      }
      const name = s.slice(i + 1, j);
      i = j;
      if (IGNORED.has(name)) continue;
      if (name === "left" || name === "right" || name === "bigl" || name === "bigr") continue; // the bracket that follows does the work
      if (name === "{" || name === "}") out.push({ k: name === "{" ? "open" : "close", v: name === "{" ? "(" : ")" });
      else if (name === "|" ) out.push({ k: "op", v: "|" });
      else if (name === "cdot" || name === "times") out.push({ k: "op", v: "*" });
      else if (name === "div") out.push({ k: "op", v: "/" });
      else if (name === "lvert" || name === "rvert" || name === "vert") out.push({ k: "op", v: "|" });
      else if (name in FUNCTIONS) out.push({ k: "fn", v: name });
      else if (GREEK.has(name)) out.push({ k: "name", v: name });
      else if (name === "lbrack" || name === "lparen") out.push({ k: "open", v: "(" });
      else if (name === "rbrack" || name === "rparen") out.push({ k: "close", v: ")" });
      else out.push({ k: "cmd", v: name });
    } else if ("([{".includes(c)) {
      out.push({ k: "open", v: c });
      i++;
    } else if (")]}".includes(c)) {
      out.push({ k: "close", v: c });
      i++;
    } else if ("+-*/^_=|".includes(c)) {
      out.push({ k: "op", v: c });
      i++;
    } else if (c === "−") {
      out.push({ k: "op", v: "-" });
      i++;
    } else if (c === "·" || c === "×") {
      out.push({ k: "op", v: "*" });
      i++;
    } else if (c === "." || c === "'") {
      i++;
    } else {
      throw new GraphParseError(`horse can't graph “${c}” yet.`);
    }
  }
  return out;
}

// ---------- Parser (recursive descent) ----------

/** What a compiled expression needs and does. */
export interface Compiled {
  fn: Fn;
  /** Every variable name it reads (not counting \pi or e when e isn't a variable). */
  names: Set<string>;
}

class Parser {
  private i = 0;
  readonly names = new Set<string>();

  constructor(private readonly t: Token[]) {}

  private peek(): Token | undefined {
    return this.t[this.i];
  }
  private next(): Token | undefined {
    return this.t[this.i++];
  }
  private isOp(v: string): boolean {
    const p = this.peek();
    return p?.k === "op" && p.v === v;
  }
  done(): boolean {
    return this.i >= this.t.length;
  }

  /** sum := term (("+" | "-") term)* */
  sum(stopAtBar = false): Fn {
    let left = this.term(stopAtBar);
    for (;;) {
      if (this.isOp("+")) {
        this.i++;
        const l = left;
        const r = this.term(stopAtBar);
        left = (e) => l(e) + r(e);
      } else if (this.isOp("-")) {
        this.i++;
        const l = left;
        const r = this.term(stopAtBar);
        left = (e) => l(e) - r(e);
      } else return left;
    }
  }

  /** term := unary (("*" | "/" | implicit) unary)* */
  term(stopAtBar: boolean, stopAtFunction = false): Fn {
    let left = this.unary(stopAtBar);
    for (;;) {
      const p = this.peek();
      if (!p) return left;
      if (p.k === "op" && (p.v === "*" || p.v === "/")) {
        this.i++;
        const l = left;
        const r = this.unary(stopAtBar);
        left = p.v === "*" ? (e) => l(e) * r(e) : (e) => l(e) / r(e);
      } else if (this.startsFactor(p, stopAtBar) && !(stopAtFunction && p.k === "fn")) {
        // Implicit multiplication: 2x, 2\pi r, a(1-e^2)
        const l = left;
        const r = this.unary(stopAtBar);
        left = (e) => l(e) * r(e);
      } else return left;
    }
  }

  private startsFactor(p: Token, stopAtBar: boolean): boolean {
    if (p.k === "num" || p.k === "name" || p.k === "fn" || p.k === "open") return true;
    if (p.k === "cmd") return p.v !== "circ";
    if (p.k === "op" && p.v === "|") return !stopAtBar;
    return false;
  }

  /** unary := "-" unary | power */
  unary(stopAtBar: boolean): Fn {
    if (this.isOp("-")) {
      this.i++;
      const f = this.unary(stopAtBar);
      return (e) => -f(e);
    }
    if (this.isOp("+")) {
      this.i++;
      return this.unary(stopAtBar);
    }
    return this.power(stopAtBar);
  }

  /** power := atom ("^" exponent)* ; also x! is not supported. */
  power(stopAtBar: boolean): Fn {
    const base = this.atom(stopAtBar);
    if (this.isOp("^")) {
      this.i++;
      const p = this.peek();
      // x^\circ: degrees
      if (p?.k === "cmd" && p.v === "circ") {
        this.i++;
        return (e) => (base(e) * Math.PI) / 180;
      }
      if (p?.k === "open" && this.t[this.i + 1]?.k === "cmd" && this.t[this.i + 1]?.v === "circ") {
        this.i += 3;
        return (e) => (base(e) * Math.PI) / 180;
      }
      const exp = this.exponent();
      return (e) => Math.pow(base(e), exp(e));
    }
    return base;
  }

  /** What follows ^: a group, or a single atom (x^2, e^x, x^-1 is read as x^{-1}). */
  private exponent(): Fn {
    if (this.isOp("-")) {
      this.i++;
      const f = this.exponent();
      return (e) => -f(e);
    }
    return this.power(false);
  }

  private group(): Fn {
    const open = this.next();
    if (open?.k !== "open") throw new GraphParseError("A { or ( is missing.");
    const f = this.sum();
    const close = this.next();
    if (close?.k !== "close") throw new GraphParseError("A } or ) is missing.");
    return f;
  }

  atom(stopAtBar: boolean): Fn {
    const t = this.next();
    if (!t) throw new GraphParseError("The formula ends too early.");
    switch (t.k) {
      case "num":
        return () => t.v;
      case "name": {
        let name = t.v;
        // A subscript is part of the name: v_0, x_{max}
        if (this.isOp("_")) {
          this.i++;
          const sub = this.next();
          if (sub?.k === "open") {
            let inner = "";
            while (this.peek() && this.peek()!.k !== "close") inner += String(this.next()!.v);
            this.i++;
            name = `${name}_${inner}`;
          } else if (sub) {
            name = `${name}_${String(sub.v)}`;
          }
        }
        this.names.add(name);
        return (e) => {
          const v = e[name];
          if (v !== undefined) return v;
          if (name === "e") return Math.E;
          return NaN;
        };
      }
      case "fn": {
        const f = FUNCTIONS[t.v]!;
        // \log_{b}(x): any base
        if (t.v === "log" && this.isOp("_")) {
          this.i++;
          const base = this.peek()?.k === "open" ? this.group() : this.atom(false);
          const arg = this.functionArgument(stopAtBar);
          return (e) => Math.log(arg(e)) / Math.log(base(e));
        }
        // \sin^2 x = (\sin x)^2
        if (this.isOp("^")) {
          this.i++;
          const pow = this.exponent();
          const arg = this.functionArgument(stopAtBar);
          return (e) => Math.pow(f(arg(e)), pow(e));
        }
        const arg = this.functionArgument(stopAtBar);
        return (e) => f(arg(e));
      }
      case "open": {
        this.i--;
        return this.group();
      }
      case "op":
        if (t.v === "|") {
          const inner = this.sum(true);
          const close = this.next();
          if (close?.k !== "op" || close.v !== "|") throw new GraphParseError("A closing | is missing.");
          return (e) => Math.abs(inner(e));
        }
        throw new GraphParseError(`Something is missing before “${t.v}”.`);
      case "cmd":
        return this.command(t.v);
      case "close":
        throw new GraphParseError("There's an extra closing bracket.");
    }
  }

  /** A function's argument: a bracketed group, or (TeX's habit) everything up to the next + or −. */
  private functionArgument(stopAtBar: boolean): Fn {
    const p = this.peek();
    if (p?.k === "open" && p.v === "(") return this.power(stopAtBar);
    return this.term(stopAtBar, true);
  }

  private command(name: string): Fn {
    switch (name) {
      case "pi":
        return () => Math.PI;
      case "infty":
        return () => Infinity;
      case "frac":
      case "dfrac":
      case "tfrac": {
        const top = this.group();
        const bottom = this.group();
        return (e) => top(e) / bottom(e);
      }
      case "sqrt": {
        // \sqrt[n]{x}
        if (this.peek()?.k === "open" && this.peek()?.v === "[") {
          this.i++;
          const n = this.sum();
          if (this.next()?.k !== "close") throw new GraphParseError("A ] is missing.");
          const x = this.group();
          return (e) => Math.pow(x(e), 1 / n(e));
        }
        const x = this.group();
        return (e) => Math.sqrt(x(e));
      }
      case "placeholder":
        throw new GraphParseError("The formula has an empty slot.");
      default:
        throw new GraphParseError(`horse can't graph \\${name} yet.`);
    }
  }
}

/** Compile a LaTeX expression (no "="). Throws GraphParseError with a plain message. */
export function compile(latex: string): Compiled {
  const tokens = tokenize(latex);
  if (tokens.length === 0) throw new GraphParseError("The formula is empty.");
  const p = new Parser(tokens);
  const fn = p.sum();
  if (!p.done()) throw new GraphParseError("Part of the formula couldn't be read.");
  return { fn, names: p.names };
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

/** Split at top-level "=" signs (not inside braces). */
function splitEquals(latex: string): string[] {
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
