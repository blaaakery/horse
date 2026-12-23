// A small, forgiving reader for the LaTeX horse's formulas are made of. It
// turns a formula into a tree that the Word export (omml.ts) and the plain
// text fallback (plainMath.ts) walk.
//
// Why our own instead of MathML from MathLive: Word needs structure MathML
// doesn't give (what an integral covers, where a unit group is), and a reader
// we control can never throw. Anything it doesn't know becomes readable text.
import {
  ACCENTS, BIG_OPERATORS, CLOSERS, DELIMITERS, FUNCTIONS, IGNORED, OPENERS, SPACES, SYMBOLS, has,
} from "./texSymbols";

export type MathStyle = { sty?: "p" | "b" | "i" | "bi"; scr?: string };

export type TexNode =
  /** One character: a letter, digit or symbol. `cls` marks halves of a delimiter pair. */
  | { t: "ch"; c: string; cls?: "open" | "close" | "middle" }
  | { t: "space"; c: string }
  | { t: "grp"; body: TexNode[] }
  | { t: "scr"; base: TexNode | null; sub: TexNode[] | null; sup: TexNode[] | null }
  | { t: "frac"; num: TexNode[]; den: TexNode[]; bar: boolean }
  | { t: "sqrt"; index: TexNode[]; body: TexNode[] }
  /** \left…\right (and binomials). "" is the invisible delimiter. */
  | { t: "fence"; open: string; close: string; body: TexNode[] }
  | { t: "big"; c: string }
  | { t: "fn"; name: string; under: boolean }
  | { t: "acc"; c: string; body: TexNode[] }
  | { t: "bar"; pos: "top" | "bot"; body: TexNode[] }
  | { t: "brace"; pos: "top" | "bot"; body: TexNode[] }
  | { t: "lim"; pos: "low" | "upp"; body: TexNode[]; lim: TexNode[] }
  | { t: "sty"; style: MathStyle; body: TexNode[] }
  | { t: "text"; s: string }
  | { t: "env"; name: string; rows: TexNode[][][] }
  | { t: "box"; body: TexNode[] }
  | { t: "align" }
  | { t: "nl" };

const STYLES: Readonly<Record<string, MathStyle>> = {
  mathrm: { sty: "p" }, operatorname: { sty: "p" }, "operatorname*": { sty: "p" }, mathup: { sty: "p" },
  mathbf: { sty: "b" }, boldsymbol: { sty: "bi" }, bm: { sty: "bi" }, mathit: { sty: "i" },
  mathsf: { sty: "p", scr: "sans-serif" }, mathtt: { sty: "p", scr: "monospace" },
  mathcal: { scr: "script" }, mathscr: { scr: "script" }, mathfrak: { scr: "fraktur" },
  mathbb: { sty: "p", scr: "double-struck" },
};
const TEXT_COMMANDS = new Set(["text", "textrm", "textup", "textnormal", "mbox", "textbf", "textit", "textsf", "texttt"]);
const NEGATIONS: Readonly<Record<string, string>> = { "=": "≠", "∈": "∉", "∼": "≁", "≡": "≢", "⊂": "⊄", "<": "≮", ">": "≯", "∃": "∄", "≈": "≉" };

/** How deep braces may nest before the rest is treated as plain characters (a damaged file can't crash us). */
const MAX_DEPTH = 60;

class Reader {
  private i = 0;
  private depth = 0;
  constructor(private readonly s: string) {}

  done(): boolean {
    return this.i >= this.s.length;
  }

  get position(): number {
    return this.i;
  }

  /** Step over a `}`, `\right` or `\end` that has nothing to close. */
  skip(): void {
    if (this.s[this.i] === "\\") {
      const n = this.name();
      if (n === "right") this.delimiter();
      else if (n === "end") this.raw();
    } else this.i++;
  }

  /** Read until a closing `}`, `\right`, `\end` or `]` (when asked), leaving it unread. */
  list(untilBracket = false): TexNode[] {
    const out: TexNode[] = [];
    while (!this.done()) {
      const c = this.s[this.i];
      if (c === "}") break;
      if (untilBracket && c === "]") break;
      if (c === "\\" && /^\\(right|end)(?![a-zA-Z])/.test(this.s.slice(this.i, this.i + 7))) break;
      if (c === "^" || c === "_") {
        this.i++;
        this.script(out, c === "^" ? "sup" : "sub", this.arg());
      } else if (c === "'") {
        this.i++;
        this.script(out, "sup", [{ t: "ch", c: "′" }]);
      } else {
        out.push(...this.atom());
      }
    }
    return out;
  }

  private script(out: TexNode[], side: "sub" | "sup", content: TexNode[]): void {
    const last = out[out.length - 1];
    if (last?.t === "scr") {
      if (last[side] === null) {
        last[side] = content;
        return;
      }
      if (side === "sup" && content.every(isPrime) && last.sup?.every(isPrime)) {
        last.sup = [...last.sup, ...content];
        return;
      }
    }
    const stands = last && last.t !== "space" && last.t !== "align" && last.t !== "nl";
    const base = stands ? (out.pop() ?? null) : null;
    out.push({ t: "scr", base, sub: side === "sub" ? content : null, sup: side === "sup" ? content : null });
  }

  /** The next single thing: a group, a command or a character. Spaces give nothing. */
  private atom(): TexNode[] {
    const c = this.s[this.i];
    if (c === "{") return [{ t: "grp", body: this.group() }];
    if (c === "\\") return this.command();
    const ch = String.fromCodePoint(this.s.codePointAt(this.i) ?? 32);
    this.i += ch.length;
    if (/\s/.test(ch)) return [];
    if (ch === "~") return [{ t: "space", c: "\u00a0" }];
    if (ch === "&") return [{ t: "align" }];
    if (ch === "$") return [];
    if (ch === "-") return [{ t: "ch", c: "−" }];
    if (ch === "*") return [{ t: "ch", c: "∗" }];
    return [{ t: "ch", c: ch }];
  }

  /** `{…}`, with the braces. */
  private group(): TexNode[] {
    this.i++;
    if (++this.depth > MAX_DEPTH) {
      const rest = this.s.slice(this.i);
      this.i = this.s.length;
      return [{ t: "text", s: rest }];
    }
    const body = this.list();
    // A stray \right or \end inside braces: step over it rather than stopping here.
    while (!this.done() && this.s[this.i] !== "}") {
      this.command();
      body.push(...this.list());
    }
    this.i++;
    this.depth--;
    return body;
  }

  /** A command's argument: a group, or the one next token (`\frac12`). */
  arg(): TexNode[] {
    while (/\s/.test(this.s[this.i] ?? "")) this.i++;
    const c = this.s[this.i];
    if (c === undefined || c === "}" || c === "&") return [];
    if (c === "{") return this.group();
    if (++this.depth > MAX_DEPTH) {
      this.i = this.s.length;
      this.depth--;
      return [];
    }
    const out = this.atom();
    this.depth--;
    return out;
  }

  /** The raw characters of a `{…}` argument (for \text and environment names). */
  private raw(): string {
    while (/\s/.test(this.s[this.i] ?? "")) this.i++;
    if (this.s[this.i] !== "{") {
      const c = this.s[this.i] ?? "";
      this.i += c.length;
      return c;
    }
    let depth = 0;
    const start = this.i + 1;
    for (; this.i < this.s.length; this.i++) {
      const c = this.s[this.i];
      if (c === "\\") this.i++;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) return this.s.slice(start, this.i++);
    }
    return this.s.slice(start);
  }

  private name(): string {
    this.i++; // the backslash
    const m = /^[a-zA-Z]+\*?/.exec(this.s.slice(this.i, this.i + 40));
    const name = m ? m[0] : (this.s[this.i] ?? "");
    this.i += name.length;
    return name;
  }

  /** The delimiter after \left, \right or \middle. */
  private delimiter(): string {
    while (/\s/.test(this.s[this.i] ?? "")) this.i++;
    if (this.s[this.i] === "\\") {
      const n = this.name();
      return DELIMITERS[n] ?? SYMBOLS[n] ?? "";
    }
    const c = this.s[this.i++] ?? "";
    return c === "." ? "" : c === "<" ? "⟨" : c === ">" ? "⟩" : c;
  }

  private command(): TexNode[] {
    const n = this.name();
    const one = (node: TexNode): TexNode[] => [node];
    if (n === "\\" || n === "newline" || n === "cr") {
      if (this.s[this.i] === "[") this.i = this.s.indexOf("]", this.i) + 1 || this.s.length;
      return one({ t: "nl" });
    }
    if (n === "placeholder") {
      // An empty slot is dropped; if something is inside, keep it.
      if (this.s[this.i] === "[") this.i = this.s.indexOf("]", this.i) + 1 || this.s.length;
      return this.s[this.i] === "{" ? this.group() : [];
    }
    if (n === "frac" || n === "dfrac" || n === "tfrac" || n === "cfrac") return one({ t: "frac", num: this.arg(), den: this.arg(), bar: true });
    if (n === "binom" || n === "dbinom" || n === "tbinom") {
      const body: TexNode = { t: "frac", num: this.arg(), den: this.arg(), bar: false };
      return one({ t: "fence", open: "(", close: ")", body: [body] });
    }
    if (n === "sqrt") {
      let index: TexNode[] = [];
      if (this.s[this.i] === "[") {
        this.i++;
        index = this.list(true);
        if (this.s[this.i] === "]") this.i++;
      }
      return one({ t: "sqrt", index, body: this.arg() });
    }
    if (n === "left") {
      const open = this.delimiter();
      if (++this.depth > MAX_DEPTH) {
        this.depth--;
        return [];
      }
      const body = this.list();
      let close = "";
      if (this.s.startsWith("\\right", this.i)) {
        this.name();
        close = this.delimiter();
      }
      this.depth--;
      return one({ t: "fence", open, close, body });
    }
    if (n === "right") {
      this.delimiter(); // nothing to close (inside an argument)
      return [];
    }
    if (n === "middle") return one({ t: "ch", c: this.delimiter(), cls: "middle" });
    if (n === "begin") return this.environment();
    if (n === "end") {
      this.raw();
      return [];
    }
    if (TEXT_COMMANDS.has(n)) {
      const s = this.raw().replace(/\\([{}$&#%_ ])/g, "$1").replace(/\$/g, "");
      return one({ t: "text", s });
    }
    if (has(STYLES, n)) return one({ t: "sty", style: STYLES[n], body: this.arg() });
    if (has(ACCENTS, n)) return one({ t: "acc", c: ACCENTS[n], body: this.arg() });
    if (n === "overline") return one({ t: "bar", pos: "top", body: this.arg() });
    if (n === "underline") return one({ t: "bar", pos: "bot", body: this.arg() });
    if (n === "overbrace") return one({ t: "brace", pos: "top", body: this.arg() });
    if (n === "underbrace") return one({ t: "brace", pos: "bot", body: this.arg() });
    if (n === "overset" || n === "stackrel" || n === "underset") {
      const lim = this.arg();
      return one({ t: "lim", pos: n === "underset" ? "low" : "upp", body: this.arg(), lim });
    }
    if (n === "boxed" || n === "fbox" || n === "cancel" || n === "bcancel") return one({ t: "box", body: this.arg() });
    if (n === "textcolor" || n === "colorbox") {
      this.raw();
      return one({ t: "grp", body: this.arg() });
    }
    if (n === "color" || n === "label" || n === "tag" || n === "hspace" || n === "vspace") {
      this.raw();
      return [];
    }
    if (n === "not") {
      const [next, ...rest] = this.atom();
      if (next?.t === "ch") return [{ t: "ch", c: NEGATIONS[next.c] ?? `${next.c}\u0338` }, ...rest];
      return next ? [next, ...rest] : [];
    }
    if (n === "bmod" || n === "mod") return one({ t: "text", s: " mod " });
    if (n === "pmod") return one({ t: "fence", open: "(", close: ")", body: [{ t: "text", s: "mod " }, ...this.arg()] });
    if (has(BIG_OPERATORS, n)) return one({ t: "big", c: BIG_OPERATORS[n] });
    if (has(FUNCTIONS, n)) return one({ t: "fn", name: n, under: FUNCTIONS[n] });
    if (has(OPENERS, n)) return one({ t: "ch", c: OPENERS[n], cls: "open" });
    if (has(CLOSERS, n)) return one({ t: "ch", c: CLOSERS[n], cls: "close" });
    if (has(SPACES, n)) return one({ t: "space", c: SPACES[n] });
    if (has(SYMBOLS, n)) return one({ t: "ch", c: SYMBOLS[n] });
    if (has(DELIMITERS, n)) return one({ t: "ch", c: DELIMITERS[n] });
    if (IGNORED.has(n)) return [];
    // Unknown: show the command itself, so nothing silently disappears.
    return n ? one({ t: "text", s: `\\${n}` }) : [];
  }

  private environment(): TexNode[] {
    const name = this.raw().replace(/\*$/, "");
    if (name === "array" || name === "alignedat" || name === "subarray") this.raw(); // the column spec
    if (++this.depth > MAX_DEPTH) {
      this.depth--;
      return [];
    }
    const body = this.list();
    this.depth--;
    if (this.s.startsWith("\\end", this.i)) {
      this.name();
      this.raw();
    }
    return [{ t: "env", name, rows: toRows(body) }];
  }
}

function isPrime(n: TexNode): boolean {
  return n.t === "ch" && n.c === "′";
}

/** Split an environment's body on `\\` into rows and on `&` into cells; a trailing empty row goes. */
export function toRows(body: TexNode[]): TexNode[][][] {
  const rows: TexNode[][][] = [[[]]];
  for (const node of body) {
    const row = rows[rows.length - 1];
    if (node.t === "nl") rows.push([[]]);
    else if (node.t === "align") row.push([]);
    else row[row.length - 1].push(node);
  }
  const last = rows[rows.length - 1];
  if (rows.length > 1 && last.length === 1 && last[0].length === 0) rows.pop();
  return rows;
}

/** A formula as a tree. Never throws; unbalanced input just gives a shorter or flatter tree. */
export function parseTex(latex: string): TexNode[] {
  const reader = new Reader(latex);
  const out = reader.list();
  // A stray } or \right stopped us early: step over it and keep going.
  while (!reader.done()) {
    reader.skip();
    out.push(...reader.list());
  }
  return out;
}
