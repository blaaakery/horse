// The scratch pane as a calculator: lines are worked out top to bottom, each
// one seeing what the lines above set. No DOM, so it's all unit tested.
import { freeNames, parseTokens, type Node } from "../graph/parse";
import { splitEquals } from "../graph/evaluate";
import { GraphParseError, tokenize, type Token } from "../graph/tokens";
import type { NoteSymbol } from "../math/symbols";
import { UnitError, isDimensionless, parseUnit, prettyUnit, sameDims, unitLatex, unitText, NO_DIMS } from "../math/units";
import { formatNumber, type Written } from "./format";
import { isPlot, makePlot, type Plot } from "./plot";
import { CalcError, evaluate, hasUnits, keep, type Context, type Quantity, type UserFunction } from "./quantity";

export type Result =
  | { kind: "empty" }
  /** A name was given a number you typed. */
  | { kind: "set" }
  /** A function was defined. */
  | { kind: "def" }
  | ({ kind: "value" } & Written)
  | { kind: "plot"; plot: Plot }
  | { kind: "error"; message: string };

export class Sheet {
  readonly vars = new Map<string, Quantity>();
  readonly functions = new Map<string, UserFunction>();

  constructor(symbols: readonly NoteSymbol[] = []) {
    for (const s of symbols) {
      if (s.value === null) continue;
      let q: Quantity = { v: s.value, d: null };
      if (s.unit.trim() !== "") {
        try {
          const u = parseUnit(s.unit);
          q = { v: s.value * u.factor, d: u.dims };
        } catch (err) {
          if (!(err instanceof UnitError)) throw err;
        }
      }
      this.vars.set(s.name, q);
    }
  }

  /** A copy to try a line in, without changing this one. */
  clone(): Sheet {
    const copy = new Sheet();
    this.vars.forEach((v, k) => copy.vars.set(k, v));
    this.functions.forEach((f, k) => copy.functions.set(k, f));
    return copy;
  }

  /** Work one line out, keeping what it sets. Never throws. */
  run(latex: string, fromPage = false): Result {
    try {
      return this.line(latex, fromPage);
    } catch (err) {
      if (err instanceof GraphParseError || err instanceof CalcError || err instanceof UnitError) {
        const message = err.message === "The formula has an empty slot." ? "Fill in the empty box." : err.message;
        return { kind: "error", message };
      }
      console.error("Scratch line failed", err);
      return { kind: "error", message: "horse couldn't work this out. Try writing it another way." };
    }
  }

  parse(tokens: Token[]): Node {
    return parseTokens(tokens, { functions: new Set(this.functions.keys()) });
  }

  context(node: Node): Context {
    return { vars: this.vars, functions: this.functions, unitsOnLine: hasUnits(node, this.functions), usedUnits: false, depth: 0, budget: { terms: 1_000_000 } };
  }

  private line(latex: string, fromPage: boolean): Result {
    if (latex.trim() === "") return { kind: "empty" };
    const all = readTokens(latex);
    if (all.length === 0) return { kind: "empty" };
    if (isPlot(all)) return { kind: "plot", plot: makePlot(latex, this) };

    const { parts, convert } = split(all);
    const last = parts[parts.length - 1]!;
    // "3 + 4 =" asks for the value of what's before the "=".
    const asked = last.length === 0;
    const sides = parts.filter((p) => p.length > 0);
    if (sides.length === 0) return { kind: "empty" };
    const rhs = sides[sides.length - 1]!;

    let name: string | null = null;
    if (parts.length > 1 && !(asked && sides.length === 1)) {
      const lhs = sides[0]!;
      const def = functionHead(lhs);
      if (def && !asked) return this.define(def, rhs, latex);
      name = nameOf(lhs);
      if (!name && !fromPage) {
        throw new CalcError("horse doesn't solve equations. Put one name alone on the left, like x = 2.");
      }
    }

    const node = this.parse(rhs);
    const c = this.context(node);
    const q = evaluate(node, c);
    check(q.v);

    if (name) {
      // A plain number that never met a unit has "no unit said", not "no unit".
      const known = q.d !== null && (!isDimensionless(q.d) || c.unitsOnLine || c.usedUnits);
      this.vars.set(name, { v: q.v, d: known ? q.d : null });
      this.functions.delete(name);
      if (isTyped(node) && !convert) return { kind: "set" };
    }
    this.vars.set("ans", q.d !== null && isDimensionless(q.d) && !c.unitsOnLine && !c.usedUnits ? { v: q.v, d: null } : q);
    return { kind: "value", ...written(q, convert) };
  }

  private define(head: { name: string; params: string[] }, rhs: Token[], latex: string): Result {
    this.functions.delete(head.name);
    const body = this.parse(rhs);
    const unknown = [...freeNames(body)].find((n) => !head.params.includes(n) && !this.vars.has(n) && n !== "e");
    if (unknown === head.name) throw new CalcError(`${keep(head.name)} can't use itself.`);
    const source = splitEquals(latex);
    this.vars.delete(head.name);
    this.functions.set(head.name, { params: head.params, body, latex: source[source.length - 1]! });
    return { kind: "def" };
  }
}

/** The line's tokens, with the letters a n s read as the one name "ans". */
export function readTokens(latex: string): Token[] {
  const t = tokenize(latex);
  const is = (k: number, v: string) => t[k]?.k === "name" && t[k].v === v;
  for (let i = 0; i + 2 < t.length; i++) {
    if (is(i, "a") && is(i + 1, "n") && is(i + 2, "s")) t.splice(i, 3, { k: "name", v: "ans" });
  }
  return t;
}

/** Cut at the "=" signs outside brackets, and take off a trailing "in <unit>". */
function split(tokens: Token[]): { parts: Token[][]; convert: string | null } {
  let t = tokens;
  let convert: string | null = null;
  const end = t[t.length - 1];
  if (end?.k === "unit") {
    const [a, b] = [t[t.length - 3], t[t.length - 2]];
    const words = a?.k === "name" && a.v === "i" && b?.k === "name" && b.v === "n";
    if (words || (b?.k === "cmd" && b.v === "in")) {
      convert = end.v;
      t = t.slice(0, words ? -3 : -2);
    }
  }
  const parts: Token[][] = [[]];
  let depth = 0;
  for (const tok of t) {
    if (tok.k === "open") depth++;
    else if (tok.k === "close") depth--;
    const top = depth === 0;
    if (top && ((tok.k === "op" && tok.v === "=") || (tok.k === "cmd" && tok.v === "approx"))) parts.push([]);
    else if (top && tok.k === "cmd" && tok.v === "ne") {
      // "5!=" is typed as 5 ≠: the factorial and then the equals sign.
      parts[parts.length - 1]!.push({ k: "op", v: "!" });
      parts.push([]);
    } else parts[parts.length - 1]!.push(tok);
  }
  return { parts, convert };
}

/** "x", "v_0", "theta", "x_{max}": the name, if these tokens are just one. */
function nameOf(tokens: Token[]): string | null {
  if (tokens[0]?.k !== "name") return null;
  try {
    const node = parseTokens(tokens);
    return node.t === "var" && node.name !== "pi" ? node.name : null;
  } catch {
    return null;
  }
}

/** "f(x)" or "g(x, y)". */
function functionHead(tokens: Token[]): { name: string; params: string[] } | null {
  const open = tokens.findIndex((t) => t.k === "open" && t.v === "(");
  const last = tokens[tokens.length - 1];
  if (open < 1 || last?.k !== "close") return null;
  const name = nameOf(tokens.slice(0, open));
  const inner = tokens.slice(open + 1, -1);
  const groups: Token[][] = [[]];
  for (const t of inner) {
    if (t.k === "op" && t.v === ",") groups.push([]);
    else groups[groups.length - 1]!.push(t);
  }
  const params = groups.map(nameOf);
  if (!name || params.some((p) => p === null)) return null;
  return { name, params: params as string[] };
}

/** A number as you'd write one down (with × 10ⁿ and units), not a sum to work out. */
function isTyped(n: Node): boolean {
  if (n.t === "num" || n.t === "unit") return true;
  if (n.t === "neg") return isTyped(n.a);
  if (n.t !== "bin") return false;
  if (n.op === "^") return (n.a.t === "num" && n.a.v === 10) || n.a.t === "unit";
  // 2/3 is a sum to show; m over s is just how a unit is written.
  if (n.op === "/" && n.a.t !== "unit" && n.b.t !== "unit") return false;
  return (n.op === "*" || n.op === "/") && isTyped(n.a) && isTyped(n.b);
}

function check(v: number): void {
  if (Number.isNaN(v)) throw new CalcError("That has no real value (like the square root of a negative number).");
  if (!Number.isFinite(v)) throw new CalcError("That's too big to show, or divides by zero.");
}

/** The answer with its unit, or in the unit that was asked for. */
function written(q: Quantity, convert: string | null): Written {
  if (convert !== null) {
    const u = parseUnit(convert);
    const shown = prettyUnit(convert);
    if (q.d === null) throw new CalcError(`horse doesn't know this answer's unit, so it can't show it in ${keep(shown)}.`);
    if (!sameDims(q.d, u.dims)) throw new CalcError(`The answer is in ${q.d.some(Boolean) ? keep(unitText(q.d)) : "no unit"}, which ${keep(shown)} can't show.`);
    const n = formatNumber(q.v / u.factor);
    return { text: `${n.text} ${shown}`, latex: `${n.latex}\\,\\left.${convert}\\right.` };
  }
  const d = q.d ?? NO_DIMS;
  const n = formatNumber(q.v);
  const unit = unitText(d);
  if (!unit) return n;
  const latex = unitLatex(d);
  // Only negative powers ("1/s"): write them as powers.
  return { text: `${n.text} ${unit}`, latex: latex ? `${n.latex}\\,${latex}` : n.latex };
}
