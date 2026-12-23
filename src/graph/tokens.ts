// Cuts MathLive's LaTeX into the tokens the evaluator reads (parse.ts).

export type Token =
  | { k: "num"; v: number; raw: string }
  | { k: "name"; v: string } // a variable: x, \theta -> "theta"
  | { k: "fn"; v: string } // \sin, \log …
  | { k: "op"; v: string } // + - * / ^ _ = ! , ' |
  | { k: "open"; v: string } // ( [ { | floor ceil
  | { k: "close"; v: string }
  | { k: "cmd"; v: string } // \frac \sqrt \pi \circ \infty …
  | { k: "unit"; v: string }; // the inside of a `unit` group (D-015), still LaTeX

export class GraphParseError extends Error {}

const GREEK = new Set([
  "alpha", "beta", "gamma", "delta", "epsilon", "varepsilon", "zeta", "eta", "theta", "vartheta", "iota", "kappa",
  "lambda", "mu", "nu", "xi", "rho", "varrho", "sigma", "varsigma", "tau", "upsilon", "phi", "varphi", "chi", "psi",
  "omega", "Gamma", "Delta", "Theta", "Lambda", "Xi", "Sigma", "Upsilon", "Phi", "Psi", "Omega",
  "hbar", "ell", "odot", "oplus",
]);

export const FUNCTION_NAMES = new Set([
  "sin", "cos", "tan", "sec", "csc", "cot", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh",
  "ln", "log", "lg", "exp", "abs", "max", "min", "gcd",
]);

/** Spacing and invisible commands that mean nothing for the value. */
const IGNORED = new Set([",", ";", ":", "!", " ", "quad", "qquad", "displaystyle", "textstyle", "limits", "bigl", "bigr"]);

/** Commands that are just another way to write a character. */
const ALIASES: Record<string, Token> = {
  cdot: { k: "op", v: "*" },
  times: { k: "op", v: "*" },
  ast: { k: "op", v: "*" },
  div: { k: "op", v: "/" },
  prime: { k: "op", v: "'" },
  vert: { k: "op", v: "|" },
  "|": { k: "op", v: "|" },
  lvert: { k: "open", v: "|" },
  rvert: { k: "close", v: "|" },
  lVert: { k: "open", v: "|" },
  rVert: { k: "close", v: "|" },
  lfloor: { k: "open", v: "floor" },
  rfloor: { k: "close", v: "floor" },
  lceil: { k: "open", v: "ceil" },
  rceil: { k: "close", v: "ceil" },
  "{": { k: "open", v: "(" },
  "}": { k: "close", v: ")" },
  lbrace: { k: "open", v: "(" },
  rbrace: { k: "close", v: ")" },
  lbrack: { k: "open", v: "[" },
  rbrack: { k: "close", v: "]" },
  lparen: { k: "open", v: "(" },
  rparen: { k: "close", v: ")" },
  exponentialE: { k: "name", v: "e" },
  differentialD: { k: "name", v: "d" },
  partial: { k: "name", v: "d" },
};

/** Where the `\right.` that closes the `\left.` at `from` starts (-1 if it's missing). */
export function closingUnit(s: string, from: number): number {
  let depth = 0;
  const re = /\\(left|right)\./g;
  re.lastIndex = from;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    depth += m[1] === "left" ? 1 : -1;
    if (depth === 0) return m.index;
  }
  return -1;
}

export function tokenize(latex: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const s = latex;
  while (i < s.length) {
    const c = s[i]!;
    const rest = s.slice(i);
    if (/\s|~/.test(c)) {
      i++;
    } else if (/[0-9.]/.test(c)) {
      // 6.674e-11 right after a number is ×10ⁿ, as on a calculator.
      const raw = /^[0-9.]+(e[-+]?[0-9]+)?/.exec(rest)![0];
      const v = Number(raw);
      if (!Number.isFinite(v)) throw new GraphParseError(`“${raw}” isn't a number.`);
      out.push({ k: "num", v, raw });
      i += raw.length;
    } else if (/[A-Za-z]/.test(c)) {
      out.push({ k: "name", v: c });
      i++;
    } else if (rest.startsWith("\\left.")) {
      const end = closingUnit(s, i);
      if (end < 0) throw new GraphParseError("A unit group isn't closed.");
      out.push({ k: "unit", v: s.slice(i + 6, end) });
      i = end + 7;
    } else if (c === "\\") {
      const m = /^\\([A-Za-z]+|.)?/.exec(rest)!;
      const name = m[1] ?? "";
      i += m[0].length;
      if (IGNORED.has(name) || name === "left" || name === "right") continue; // the bracket that follows does the work
      if (name === "mathrm" || name === "operatorname" || name === "text" || name === "mathit") {
        // An upright word is that word; anything longer is read as usual.
        const word = /^\{([A-Za-z]+)\}/.exec(s.slice(i));
        if (!word) continue;
        i += word[0].length;
        if (FUNCTION_NAMES.has(word[1]!)) out.push({ k: "fn", v: word[1]! });
        else for (const v of word[1]!) out.push({ k: "name", v });
      } else if (name in ALIASES) {
        // \left| and \right| say which side they are, so bars can nest.
        const side = /\\(left|right)\s*$/.exec(s.slice(0, i - m[0].length))?.[1];
        const t = ALIASES[name]!;
        out.push(side && (name === "|" || name === "vert") ? { k: side === "left" ? "open" : "close", v: "|" } : t);
      } else if (FUNCTION_NAMES.has(name)) out.push({ k: "fn", v: name });
      else if (GREEK.has(name)) out.push({ k: "name", v: name });
      else out.push({ k: "cmd", v: name });
    } else if (c === "|") {
      const side = /\\(left|right)\s*$/.exec(s.slice(0, i))?.[1];
      out.push(side ? { k: side === "left" ? "open" : "close", v: "|" } : { k: "op", v: "|" });
      i++;
    } else if ("([{".includes(c)) {
      out.push({ k: "open", v: c });
      i++;
    } else if (")]}".includes(c)) {
      out.push({ k: "close", v: c });
      i++;
    } else if ("+-*/^_=!,'".includes(c)) {
      out.push({ k: "op", v: c });
      i++;
    } else if (c === "−") {
      out.push({ k: "op", v: "-" });
      i++;
    } else if (c === "·" || c === "×") {
      out.push({ k: "op", v: "*" });
      i++;
    } else {
      throw new GraphParseError(`horse can't read “${c}” yet.`);
    }
  }
  return out;
}
