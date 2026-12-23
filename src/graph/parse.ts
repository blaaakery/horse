// Turns tokens into a small tree, which evaluate.ts (graphs) and
// scratch/quantity.ts (with units) then work out. horse only reads what its
// own math fields produce, so this covers that subset of LaTeX (D-028).
//
// Precedence, loosest first: + −; × ÷ and writing things side by side (left to
// right); a leading −; powers and !. So −x² is −(x²), 2^3^2 is 2^(3^2), and a
// function without brackets takes what's written side by side after it
// (sin 2x), stopping at + − · ÷ and at the next function.
import { parseUnit, UnitError, type Unit } from "../math/units";
import { GraphParseError, tokenize, type Token } from "./tokens";

export type Node =
  | { t: "num"; v: number }
  | { t: "var"; name: string }
  | { t: "neg"; a: Node }
  | { t: "bin"; op: "+" | "-" | "*" | "/" | "^"; a: Node; b: Node }
  /** A built-in function; `pow` is the n in sin^n x. */
  | { t: "fn"; name: string; args: Node[]; pow?: Node }
  | { t: "log"; base: Node; arg: Node }
  | { t: "root"; x: Node; n: Node }
  | { t: "wrap"; kind: "abs" | "floor" | "ceil"; a: Node }
  | { t: "fact"; a: Node; double?: boolean }
  | { t: "degrees"; a: Node }
  | { t: "binom"; n: Node; k: Node }
  | { t: "repeat"; kind: "sum" | "prod"; v: string; from: Node; to: Node; body: Node }
  | { t: "int"; v: string; from: Node; to: Node; body: Node }
  | { t: "deriv"; v: string; body: Node }
  /** A function you defined: f(3), or f′(3). */
  | { t: "call"; name: string; args: Node[]; prime: boolean }
  | { t: "unit"; unit: Unit };

export interface ParseOptions {
  /** Names of functions the user has defined, so f(3) is a call and not f × 3. */
  functions?: ReadonlySet<string>;
}

const num = (v: number): Node => ({ t: "num", v });

class Parser {
  private i = 0;
  /** True while reading an integrand, where "dx" ends it. */
  private inIntegrand = false;

  constructor(
    private readonly t: Token[],
    private readonly opts: ParseOptions,
  ) {}

  private peek(ahead = 0): Token | undefined {
    return this.t[this.i + ahead];
  }
  private next(): Token | undefined {
    return this.t[this.i++];
  }
  private isOp(v: string): boolean {
    const p = this.peek();
    return p?.k === "op" && p.v === v;
  }
  private eat(v: string): boolean {
    if (!this.isOp(v)) return false;
    this.i++;
    return true;
  }
  private atDifferential(): boolean {
    const p = this.peek();
    return this.inIntegrand && p?.k === "name" && p.v === "d" && this.peek(1)?.k === "name";
  }

  /** Read the whole token list as one expression. */
  whole(): Node {
    const node = this.expression();
    if (this.i < this.t.length) {
      const p = this.peek()!;
      if (p.k === "close") throw new GraphParseError("There's an extra closing bracket.");
      throw new GraphParseError("Part of the formula couldn't be read.");
    }
    return node;
  }

  private expression(): Node {
    let left = this.term();
    for (;;) {
      if (this.eat("+")) left = { t: "bin", op: "+", a: left, b: this.term() };
      else if (this.eat("-")) left = { t: "bin", op: "-", a: left, b: this.term() };
      else return left;
    }
  }

  private term(): Node {
    let left = this.unary();
    for (;;) {
      if (this.eat("*")) left = { t: "bin", op: "*", a: left, b: this.unary() };
      else if (this.eat("/")) left = { t: "bin", op: "/", a: left, b: this.unary() };
      else if (this.peek()?.k === "cmd" && ["pm", "mp"].includes(this.peek()!.v as string)) return this.command("pm");
      else if (this.startsFactor()) left = { t: "bin", op: "*", a: left, b: this.unary() };
      else return left;
    }
  }

  /** Is the next token something that multiplies just by being written there? */
  private startsFactor(): boolean {
    const p = this.peek();
    if (!p || this.atDifferential()) return false;
    if (p.k === "num" || p.k === "name" || p.k === "fn" || p.k === "open" || p.k === "unit") return true;
    if (p.k === "cmd") return !["circ", "degree", "pm", "mp", "to", "in", "approx", "le", "ge", "ne"].includes(p.v);
    return false;
  }

  private unary(): Node {
    if (this.eat("-")) return { t: "neg", a: this.unary() };
    if (this.eat("+")) return this.unary();
    return this.postfix(this.atom());
  }

  private postfix(node: Node): Node {
    for (;;) {
      if (this.eat("!")) node = { t: "fact", a: node, ...(this.eat("!") ? { double: true } : {}) };
      else if (this.isDegree()) node = { t: "degrees", a: node };
      else if (this.eat("^")) node = this.isDegree(true) ? { t: "degrees", a: node } : { t: "bin", op: "^", a: node, b: this.exponent() };
      else return node;
    }
  }

  /** ^\circ, ^{\circ} or \degree; steps over it if so. */
  private isDegree(afterCaret = false): boolean {
    const p = this.peek();
    const q = this.peek(1);
    const circ = (t: Token | undefined) => t?.k === "cmd" && (t.v === "circ" || t.v === "degree");
    if (p?.k === "cmd" && (p.v === "degree" || (p.v === "circ" && afterCaret))) this.i++;
    else if (p?.k === "op" && p.v === "^" && circ(q)) this.i += 2;
    else if (afterCaret && p?.k === "open" && p.v === "{" && circ(q) && this.peek(2)?.k === "close") this.i += 3;
    else return false;
    return true;
  }

  /** What follows ^: a {group}, or one thing (x^2, e^x, x^-1), which may carry its own ^. */
  private exponent(): Node {
    if (this.eat("-")) return { t: "neg", a: this.exponent() };
    const one = this.argument();
    return this.eat("^") ? { t: "bin", op: "^", a: one, b: this.exponent() } : one;
  }

  /** One argument as TeX means it: a {group}, or a single token (\frac12 is a half). */
  private argument(): Node {
    const p = this.peek();
    if (!p) throw new GraphParseError("The formula ends too early.");
    if (p.k === "num" && p.raw.length > 1) {
      // Only the first digit belongs here.
      const rest = p.raw.slice(1);
      this.t.splice(this.i, 1, { k: "num", v: Number(p.raw[0]), raw: p.raw[0]! }, { k: "num", v: Number(rest), raw: rest });
    }
    return this.atom();
  }

  /** The tokens of one argument, without its braces. */
  private slice(): Token[] {
    const p = this.peek();
    if (!(p?.k === "open" && p.v === "{")) {
      const start = this.i;
      this.argument();
      return this.t.slice(start, this.i);
    }
    let depth = 0;
    const start = this.i + 1;
    for (; this.i < this.t.length; this.i++) {
      const t = this.t[this.i]!;
      if (t.k === "open" && t.v === "{") depth++;
      else if (t.k === "close" && t.v === "}" && --depth === 0) return this.t.slice(start, this.i++);
    }
    throw new GraphParseError("A } is missing.");
  }

  private sub(tokens: Token[]): Node {
    if (tokens.length === 0) throw new GraphParseError("Fill in the empty box.");
    return new Parser(tokens, this.opts).whole();
  }

  /** What's inside a bracket that was just opened, comma-separated, and its closer. */
  private bracket(open: string): Node[] {
    const outer = this.inIntegrand;
    this.inIntegrand = false;
    const items = [this.expression()];
    while (this.eat(",")) items.push(this.expression());
    this.inIntegrand = outer;
    const close = this.next();
    const kind = (v: string) => (v === "floor" || v === "ceil" || v === "|" ? v : "plain");
    const barClose = open === "|" && close?.k === "op" && close.v === "|";
    if (!barClose && (close?.k !== "close" || kind(close.v) !== kind(open))) {
      throw new GraphParseError(open === "|" ? "A closing | is missing." : "A closing bracket is missing.");
    }
    return items;
  }

  private one(items: Node[]): Node {
    if (items.length > 1) throw new GraphParseError("A comma doesn't belong there.");
    return items[0]!;
  }

  /** A letter with its subscript: v_0, x_{max}. */
  private name(first: string): string {
    if (!this.eat("_")) return first;
    const p = this.peek();
    if (!(p?.k === "open" && p.v === "{")) {
      const t = this.next();
      return t ? `${first}_${t.k === "num" ? t.raw : t.v}` : first;
    }
    const inner = this.slice().map((t) => (t.k === "num" ? t.raw : t.v));
    return `${first}_${inner.join("")}`;
  }

  private atom(): Node {
    const t = this.next();
    if (!t) throw new GraphParseError("The formula ends too early.");
    switch (t.k) {
      case "num":
        return num(t.v);
      case "name": {
        const name = this.name(t.v);
        if (this.opts.functions?.has(name)) {
          let prime = false;
          while (this.eat("'")) prime = true;
          if (this.isOp("^") && (this.peek(1)?.k === "op" ? this.peek(1)!.v === "'" : this.peek(2)?.v === "'")) {
            // MathLive writes f′ as f^{\prime}.
            this.i++;
            this.slice();
            prime = true;
          }
          const p = this.peek();
          if (p?.k === "open" && p.v === "(") {
            this.i++;
            return { t: "call", name, args: this.bracket("("), prime };
          }
          throw new GraphParseError(`${name} is a function. Write it like ${name}(2).`);
        }
        return { t: "var", name };
      }
      case "unit": {
        try {
          return { t: "unit", unit: parseUnit(t.v) };
        } catch (err) {
          if (err instanceof UnitError) throw new GraphParseError(err.message);
          throw err;
        }
      }
      case "fn":
        return this.func(t.v);
      case "open": {
        const items = this.bracket(t.v);
        const a = this.one(items);
        if (t.v === "|") return { t: "wrap", kind: "abs", a };
        if (t.v === "floor" || t.v === "ceil") return { t: "wrap", kind: t.v, a };
        return a;
      }
      case "close":
        throw new GraphParseError(t.v === "}" ? "Fill in the empty box." : "There's an extra closing bracket.");
      case "op":
        if (t.v === "|") return { t: "wrap", kind: "abs", a: this.one(this.bracket("|")) };
        throw new GraphParseError(`Something is missing before “${t.v}”.`);
      case "cmd":
        return this.command(t.v);
    }
  }

  private func(name: string): Node {
    let f = name;
    let pow: Node | undefined;
    if (f === "log" && this.eat("_")) {
      const base = this.argument();
      return { t: "log", base, arg: this.functionArguments()[0]! };
    }
    if (this.eat("^")) {
      const exp = this.exponent();
      // sin^{-1} is the inverse, not 1/sin.
      const inverse = exp.t === "neg" && exp.a.t === "num" && exp.a.v === 1;
      if (inverse && /^(sin|cos|tan)h?$/.test(f)) f = f.endsWith("h") ? `ar${f}` : `arc${f}`;
      else if (inverse && /^(sec|csc|cot)$/.test(f)) f = `arc${f}`;
      else pow = exp;
    }
    const args = this.functionArguments();
    if (args.length > 1 && !["max", "min", "gcd"].includes(f)) throw new GraphParseError(`${name} takes one value.`);
    return { t: "fn", name: f, args, pow };
  }

  /** A bracketed list, or (TeX's habit) everything written side by side after the function. */
  private functionArguments(): Node[] {
    const p = this.peek();
    if (!p) throw new GraphParseError("The function needs something to work on.");
    if (p.k === "open" && p.v === "(") {
      this.i++;
      return this.bracket("(");
    }
    let arg = this.unary();
    while (this.startsFactor() && this.peek()!.k !== "fn") arg = { t: "bin", op: "*", a: arg, b: this.unary() };
    return [arg];
  }

  private command(name: string): Node {
    switch (name) {
      case "pi":
        return { t: "var", name: "pi" };
      case "infty":
        return num(Infinity);
      case "frac":
      case "dfrac":
      case "tfrac":
        return this.fraction();
      case "sqrt": {
        const p = this.peek();
        if (p?.k === "open" && p.v === "[") {
          this.i++;
          const n = this.one(this.bracket("["));
          return { t: "root", x: this.argument(), n };
        }
        return { t: "root", x: this.argument(), n: num(2) };
      }
      case "binom":
        return { t: "binom", n: this.argument(), k: this.argument() };
      case "sum":
      case "prod":
        return this.repeat(name);
      case "int":
        return this.integral();
      case "placeholder":
        // MathLive writes \placeholder{}.
        throw new GraphParseError("The formula has an empty slot.");
      case "pm":
      case "mp":
        throw new GraphParseError("± gives two answers, and horse works out one. Use + or − instead.");
      case "lim":
        throw new GraphParseError("horse can't graph or work out limits yet.");
      default:
        throw new GraphParseError(`horse can't graph or work out \\${name} yet.`);
    }
  }

  /** A fraction, or a derivative: d over dx. */
  private fraction(): Node {
    const top = this.slice();
    const bottom = this.slice();
    const d = (t: Token | undefined) => t?.k === "name" && t.v === "d";
    if (d(top[0]) && d(bottom[0]) && bottom[1]?.k === "name") {
      const reader = new Parser(bottom.slice(2), this.opts);
      const v = reader.name(bottom[1].v);
      if (reader.i === reader.t.length) {
        // d(…)/dx has its formula on top; d/dx has it after.
        if (top.length > 1) return { t: "deriv", v, body: this.sub(top.slice(1)) };
        return { t: "deriv", v, body: this.term() };
      }
    }
    // ∫ dx/(1 + x²): the dx on top ends the integral, as if it came after.
    if (this.inIntegrand && d(top[top.length - 2]) && top[top.length - 1]?.k === "name") {
      this.t.splice(this.i, 0, ...top.splice(-2));
    }
    return { t: "bin", op: "/", a: top.length ? this.sub(top) : num(1), b: this.sub(bottom) };
  }

  /** The _{…} and ^{…} after ∑ ∏ ∫, in either order. */
  private bounds(what: string): { low: Token[]; high: Token[] } {
    let low: Token[] | undefined;
    let high: Token[] | undefined;
    for (;;) {
      if (!low && this.eat("_")) low = this.slice();
      else if (!high && this.eat("^")) high = this.slice();
      else break;
    }
    const empty = (t: Token[] | undefined) => !t || t.length === 0 || t.some((x) => x.k === "cmd" && x.v === "placeholder");
    if (empty(low) || empty(high)) throw new GraphParseError(`${what} has an empty slot. It needs both bounds filled in.`);
    return { low: low!, high: high! };
  }

  private repeat(kind: "sum" | "prod"): Node {
    const what = kind === "sum" ? "A sum" : "A product";
    const { low, high } = this.bounds(what);
    const reader = new Parser(low, this.opts);
    const first = reader.next();
    const v = first?.k === "name" ? reader.name(first.v) : "";
    if (!v || !reader.eat("=")) throw new GraphParseError(`${what} starts like i = 1 underneath.`);
    const from = this.sub(low.slice(reader.i));
    return { t: "repeat", kind, v, from, to: this.sub(high), body: this.term() };
  }

  private integral(): Node {
    const { low, high } = this.bounds("An integral");
    const from = this.sub(low);
    const to = this.sub(high);
    const outer = this.inIntegrand;
    this.inIntegrand = true;
    const body = this.atDifferential() ? num(1) : this.expression();
    const found = this.atDifferential();
    this.inIntegrand = outer;
    if (!found) throw new GraphParseError("horse can't graph or work out an integral without its dx at the end.");
    this.i++;
    const t = this.next()!;
    return { t: "int", v: this.name(String(t.v)), from, to, body };
  }
}

/** Parse tokens as one expression (no "="). */
export function parseTokens(tokens: Token[], opts: ParseOptions = {}): Node {
  if (tokens.length === 0) throw new GraphParseError("The formula is empty.");
  return new Parser([...tokens], opts).whole();
}

export const parse = (latex: string, opts: ParseOptions = {}): Node => parseTokens(tokenize(latex), opts);

/** The parts of a node that are nodes themselves. */
export function children(n: Node): Node[] {
  switch (n.t) {
    case "num":
    case "var":
    case "unit":
      return [];
    case "neg":
    case "fact":
    case "degrees":
    case "wrap":
      return [n.a];
    case "bin":
      return [n.a, n.b];
    case "fn":
      return n.pow ? [...n.args, n.pow] : n.args;
    case "log":
      return [n.base, n.arg];
    case "root":
      return [n.x, n.n];
    case "binom":
      return [n.n, n.k];
    case "repeat":
    case "int":
      return [n.from, n.to, n.body];
    case "deriv":
      return [n.body];
    case "call":
      return n.args;
  }
}

/** Every variable an expression reads from outside (not π, and not a sum's or integral's own letter). */
export function freeNames(node: Node): Set<string> {
  const out = new Set<string>();
  const walk = (n: Node, bound: ReadonlySet<string>): void => {
    if (n.t === "var") {
      if (n.name !== "pi" && !bound.has(n.name)) out.add(n.name);
    } else if (n.t === "repeat" || n.t === "int") {
      walk(n.from, bound);
      walk(n.to, bound);
      walk(n.body, new Set([...bound, n.v]));
    } else {
      // d/dx reads x's value from outside: it's the point the slope is taken at.
      if (n.t === "deriv" && !bound.has(n.v)) out.add(n.v);
      children(n).forEach((c) => walk(c, bound));
    }
  };
  walk(node, new Set());
  return out;
}
