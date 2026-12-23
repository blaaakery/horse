// Which letters a formula uses, and which it defines. The structure pane lists
// the ones the note never defines, so you know what still needs a meaning.
// Pure: it reads LaTeX strings, not live fields.
//
// Names are spelled the way the graph evaluator spells variables ("v_0",
// "theta", "x_max"), by asking its tokenizer, so a symbol added from here is
// found when a formula is worked out.
import { tokenize } from "../graph/evaluate";

export interface Letter {
  name: string;
  /** How it's written: "r_{1}", "\theta". */
  latex: string;
}

/** The name of `base` with an optional subscript, as evaluate.ts would name it. */
export function variableName(base: string, sub = ""): string {
  const word = (latex: string): string => {
    try {
      return tokenize(latex.replace(/\\mathrm|\\text|\\operatorname/g, ""))
        .filter((t) => t.k !== "open" && t.k !== "close")
        .map((t) => String(t.v))
        .join("");
    } catch {
      return latex.replace(/[\\{}\s]/g, "");
    }
  };
  const name = base.startsWith("\\") ? base.slice(1) : base;
  const tail = word(sub);
  return tail ? `${name}_${tail}` : name;
}

const GREEK =
  "alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Sigma Upsilon Phi Psi Omega".split(
    " ",
  );
/** Commands that are letters you might give a value. (\pi is a constant.) */
const LETTER_COMMANDS = new Set([...GREEK, "hbar", "ell"]);
const SUB_WORDS: Record<string, string> = { odot: "\\odot", oplus: "\\oplus" };

/** How to write a name: "v_0" -> "v_{0}", "M_odot" -> "M_{\odot}", "theta" -> "\theta". */
export function nameToLatex(name: string): string {
  const [base = "", ...tail] = name.split("_");
  const head = LETTER_COMMANDS.has(base) ? `\\${base}` : base;
  if (tail.length === 0) return head;
  const sub = tail.join("_");
  const inner = SUB_WORDS[sub] ?? (LETTER_COMMANDS.has(sub) ? `\\${sub}` : /^[a-z]{3,}$/.test(sub) ? `\\mathrm{${sub}}` : sub);
  return `${head}_{${inner}}`;
}

/** What someone types into the deck ("v_0", "theta", "M_\odot", "x_{max}") as a symbol, or null. */
export function parseLetter(typed: string): Letter | null {
  const text = typed.trim().replace(/\s+/g, "");
  const m = /^(\\?[A-Za-z]+)(?:_(\{[^{}]*\}|\\?[A-Za-z0-9]+))?$/.exec(text);
  if (!m) return null;
  const base = m[1]!.replace(/^\\/, "");
  if (base.length > 1 && !LETTER_COMMANDS.has(base)) return null;
  const sub = m[2]?.replace(/^\{|\}$/g, "") ?? "";
  const name = variableName(LETTER_COMMANDS.has(base) ? `\\${base}` : base, sub);
  return { name, latex: nameToLatex(name) };
}

// ---------- Reading a formula ----------

/** A token, or a `{…}` group of them. */
type Node = string | Node[];

function read(latex: string): Node[] {
  const tokens = latex.match(/\\[a-zA-Z]+|\\.|[{}]|[^\s{}\\]/g) ?? [];
  const root: Node[] = [];
  const open: Node[][] = [root];
  for (const t of tokens) {
    if (t === "{") {
      const group: Node[] = [];
      open[open.length - 1]!.push(group);
      open.push(group);
    } else if (t === "}") {
      if (open.length > 1) open.pop();
    } else open[open.length - 1]!.push(t);
  }
  return root;
}

const source = (n: Node | undefined): string =>
  n === undefined ? "" : typeof n === "string" ? n : `{${n.map(source).join("")}}`;
const inner = (n: Node | undefined): Node[] => (n === undefined ? [] : typeof n === "string" ? [n] : n);

const isLetter = (n: Node | undefined): n is string =>
  typeof n === "string" && (/^[A-Za-z]$/.test(n) || LETTER_COMMANDS.has(n.slice(1)));

/** Text in these is words or a set's name, not letters. */
const WORDS = new Set(["\\mathrm", "\\text", "\\textrm", "\\operatorname", "\\mathbb", "\\placeholder", "\\begin", "\\end"]);
const isD = (n: Node | undefined): boolean => n === "d" || n === "\\differentialD" || n === "\\partial";

interface Out {
  letters: Map<string, Letter>;
}

/** The letter at `seq[i]` with its subscript: the name, and where reading goes on. */
function letterAt(seq: Node[], i: number): { letter: Letter; base: string; next: number; rest: Node[] } {
  const base = seq[i] as string;
  let k = i + 1;
  const rest: Node[] = [];
  let sub = "";
  // x', x^2_1: primes and powers can sit between a letter and its subscript.
  while (seq[k] === "'" || seq[k] === "\\prime" || seq[k] === "^" || seq[k] === "_") {
    if (seq[k] === "_") {
      sub = source(seq[k + 1]).replace(/^\{(.*)\}$/, "$1");
      k += 2;
    } else if (seq[k] === "^") {
      rest.push(...inner(seq[k + 1]));
      k += 2;
    } else k++;
  }
  const plain = sub === "\\placeholder{}" ? "" : sub;
  return {
    letter: { name: variableName(base, plain), latex: plain ? `${base}_{${plain}}` : base },
    base,
    next: k,
    rest,
  };
}

/** `_{…}` and `^{…}` right after an operator. */
function limits(seq: Node[], i: number): { sub: Node[]; sup: Node[]; next: number } {
  let sub: Node[] = [];
  let sup: Node[] = [];
  let k = i;
  for (;;) {
    if (seq[k] === "\\limits" || seq[k] === "\\nolimits") k++;
    else if (seq[k] === "_") {
      sub = inner(seq[k + 1]);
      k += 2;
    } else if (seq[k] === "^") {
      sup = inner(seq[k + 1]);
      k += 2;
    } else return { sub, sup, next: k };
  }
}

/** The `d` that closes the integral starting before `from`, not one for an integral inside it. */
function closingD(seq: Node[], from: number): number {
  for (const spaced of [true, false]) {
    let nested = 0;
    for (let k = from; k < seq.length - 1; k++) {
      if (/^\\i*o?int$/.test(source(seq[k]))) nested++;
      if (!isD(seq[k]) || !isLetter(seq[k + 1]) || (spaced && seq[k - 1] !== "\\,")) continue;
      if (nested === 0) return k;
      nested--;
    }
  }
  return -1;
}

/** Add every letter in `seq` that isn't bound (a summation index, a variable of integration). */
function walk(seq: Node[], bound: ReadonlySet<string>, out: Out): void {
  let i = 0;
  while (i < seq.length) {
    const t = seq[i]!;
    if (typeof t !== "string") {
      walk(t, bound, out);
      i++;
    } else if (WORDS.has(t)) {
      i += 2;
    } else if (t === "\\left" && seq[i + 1] === ".") {
      // The invisible brackets of a unit (skip it); with a bar after, it's "evaluate at".
      let depth = 0;
      let k = i;
      for (; k < seq.length; k++) {
        if (seq[k] === "\\left") depth++;
        else if (seq[k] === "\\right" && --depth === 0) break;
      }
      if (seq[k + 1] === ".") i = k + 2;
      else i += 2;
    } else if (t === "\\left" || t === "\\right") {
      i += 2;
    } else if (/^\\i*o?int$/.test(t)) {
      const { sub, sup, next } = limits(seq, i + 1);
      walk(sub, bound, out);
      walk(sup, bound, out);
      const d = closingD(seq, next);
      if (d < 0) {
        i = next;
        continue;
      }
      const v = letterAt(seq, d + 1);
      walk(seq.slice(next, d), new Set([...bound, v.letter.name]), out);
      walk(v.rest, bound, out);
      i = v.next;
    } else if (t === "\\sum" || t === "\\prod" || t === "\\lim") {
      const { sub, sup, next } = limits(seq, i + 1);
      const split = sub.findIndex((n) => (t === "\\lim" ? n === "\\to" || n === "\\rightarrow" : n === "="));
      const index = isLetter(sub[0]) ? letterAt(sub, 0).letter.name : null;
      walk(split < 0 ? (index ? [] : sub) : sub.slice(split + 1), bound, out);
      walk(sup, bound, out);
      walk(seq.slice(next), index ? new Set([...bound, index]) : bound, out);
      return;
    } else if (t === "\\frac" && isD(inner(seq[i + 1])[0]) && isD(inner(seq[i + 2])[0])) {
      const top = inner(seq[i + 1]).slice(1);
      const bottom = inner(seq[i + 2]).slice(1);
      const v = isLetter(bottom[0]) ? letterAt(bottom, 0).letter.name : null;
      const within = v ? new Set([...bound, v]) : bound;
      walk(top, within, out);
      walk(bottom, within, out);
      i += 3;
    } else if (isD(t) && seq[i + 1] === "\\placeholder") {
      i += 3; // `d□`: an integral whose variable isn't filled in yet
    } else if (isD(t) && seq[i - 1] === "\\," && isLetter(seq[i + 1])) {
      i = letterAt(seq, i + 1).next;
    } else if (isLetter(t)) {
      // ΔT is a change in T, not a letter called Δ.
      if (t === "\\Delta" && isLetter(seq[i + 1])) {
        i++;
        continue;
      }
      const { letter, next, rest } = letterAt(seq, i);
      const constant = letter.name === "e" || letter.name === "i";
      if (!constant && !bound.has(letter.name) && !out.letters.has(letter.name)) out.letters.set(letter.name, letter);
      walk(rest, bound, out);
      i = next;
    } else i++;
  }
}

export interface Reading {
  /** Left of the first "=": what this formula defines. */
  defines: Letter[];
  /** Every free letter in it, in order. */
  uses: Letter[];
}

const cache = new Map<string, Reading>();

/** What one formula defines and uses. Remembered, since a note has many formulas and few change. */
export function readFormula(latex: string): Reading {
  const known = cache.get(latex);
  if (known) return known;
  const seq = read(latex);
  const uses: Out = { letters: new Map() };
  walk(seq, new Set(), uses);
  const equals = seq.indexOf("=");
  const defines: Out = { letters: new Map() };
  if (equals > 0) walk(seq.slice(0, equals), new Set(), defines);
  const reading = { defines: [...defines.letters.values()], uses: [...uses.letters.values()] };
  if (cache.size > 2000) cache.clear();
  cache.set(latex, reading);
  return reading;
}

/** Letters used somewhere in `formulas` that nothing defines, in order of first use. */
export function undefinedLetters(formulas: readonly string[], symbols: Iterable<string>): Letter[] {
  const defined = new Set(symbols);
  const used = new Map<string, Letter>();
  for (const latex of formulas) {
    const { defines, uses } = readFormula(latex);
    defines.forEach((l) => defined.add(l.name));
    uses.forEach((l) => used.has(l.name) || used.set(l.name, l));
  }
  return [...used.values()].filter((l) => !defined.has(l.name));
}
