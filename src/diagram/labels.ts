// Diagram labels: text with `$…$` formulas inside, e.g. "normal $\vec{F}_N$".
//
// One shortcut, so free-body labels need no typing tricks: a plain word with _
// or ^ in it (F_g, v^2, v_0x) is a formula too. On screen formulas are typeset
// by MathLive; for the Word export they become simple Unicode runs.

export interface LabelPart {
  math: boolean;
  value: string;
}

/** A word like F_g, v^2 or F_{net}: math without the dollar signs. */
const SHORT = /[A-Za-zΑ-Ωα-ω0-9]+(?:[_^](?:\{[^{}$]*\}|[A-Za-z0-9]+))+/g;

function braced(word: string): string {
  return word.replace(/([_^])([A-Za-z0-9]+)/g, "$1{$2}");
}

export function parseLabel(label: string): LabelPart[] {
  const parts: LabelPart[] = [];
  const text = (value: string) => {
    let last = 0;
    for (const m of value.matchAll(SHORT)) {
      if (m.index > last) parts.push({ math: false, value: value.slice(last, m.index) });
      parts.push({ math: true, value: braced(m[0]) });
      last = m.index + m[0].length;
    }
    if (last < value.length) parts.push({ math: false, value: value.slice(last) });
  };
  // Split at unescaped dollars: odd pieces are formulas. A lone $ is just text.
  const pieces = label.split(/(?<!\\)\$/);
  if (pieces.length % 2 === 0) {
    const tail = pieces.pop() as string;
    pieces[pieces.length - 1] += `$${tail}`;
  }
  pieces.forEach((piece, i) => {
    if (i % 2) {
      if (piece) parts.push({ math: true, value: piece });
    } else if (piece) text(piece.replace(/\\\$/g, "$"));
  });
  return parts;
}

export interface Run {
  text: string;
  shift?: "sub" | "sup";
}

const SYMBOLS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ",
  vartheta: "ϑ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ",
  tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω", Gamma: "Γ", Delta: "Δ",
  Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  cdot: "·", times: "×", div: "÷", pm: "±", mp: "∓", approx: "≈", neq: "≠", ne: "≠", leq: "≤", le: "≤",
  geq: "≥", ge: "≥", equiv: "≡", sim: "∼", propto: "∝", perp: "⊥", parallel: "∥", angle: "∠", triangle: "△",
  infty: "∞", degree: "°", circ: "°", partial: "∂", nabla: "∇", odot: "⊙", sum: "∑", prod: "∏", int: "∫", iint: "∬",
  oint: "∮", to: "→", rightarrow: "→", leftarrow: "←", uparrow: "↑", downarrow: "↓", mapsto: "↦",
  Rightarrow: "⇒", Leftrightarrow: "⇔", implies: "⟹", iff: "⟺", therefore: "∴", because: "∵", hbar: "ℏ",
  ell: "ℓ", cdots: "⋯", ldots: "…", dots: "…", in: "∈", notin: "∉", subset: "⊂", subseteq: "⊆", cup: "∪",
  cap: "∩", emptyset: "∅", forall: "∀", exists: "∃", neg: "¬", lfloor: "⌊", rfloor: "⌋", lceil: "⌈",
  rceil: "⌉", vert: "|", Vert: "‖", mid: "|", prime: "′", ast: "∗", star: "⋆", bullet: "•", "{": "{", "}": "}",
  ",": " ", ";": " ", ":": " ", "!": "", " ": " ", quad: " ", qquad: "  ",
};

const ACCENTS: Record<string, string> = { vec: "⃗", hat: "̂", bar: "̄", overline: "̄", dot: "̇", ddot: "̈", tilde: "̃" };

const BLACKBOARD: Record<string, string> = { R: "ℝ", N: "ℕ", Q: "ℚ", C: "ℂ", Z: "ℤ" };

const SUB: Record<string, string> = { ...pairs("0123456789+-=()", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎"), ...pairs("aehklmnopstx", "ₐₑₕₖₗₘₙₒₚₛₜₓ") };
const SUP: Record<string, string> = { ...pairs("0123456789+-=()ni", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ"), "°": "°", "′": "′", "−": "⁻" };

function pairs(from: string, to: string): Record<string, string> {
  const out = [...to];
  return Object.fromEntries([...from].map((c, i) => [c, out[i]]));
}

/** A formula as runs of Unicode; what has no Unicode form keeps a raised or lowered run. */
export function latexRuns(latex: string): Run[] {
  const tokens = latex.match(/\\[A-Za-z]+|\\.|[\s\S]/g) ?? [];
  let at = 0;
  const flat = (runs: Run[]) => runs.map((r) => r.text).join("");

  /** The next argument: a {group} or one token. */
  const argument = (): Run[] => {
    while (tokens[at] === " ") at++;
    if (at >= tokens.length) return [];
    if (tokens[at] === "{") {
      at++;
      return sequence("}");
    }
    return token(tokens[at++]);
  };

  const token = (t: string): Run[] => {
    if (t === "{") return sequence("}");
    if (t === "}" || t === "&") return [];
    if (t === "~") return [{ text: " " }];
    if (t === "-") return [{ text: "−" }];
    if (t === "'") return [{ text: "′" }];
    if (t === " ") return [];
    if (t === "_" || t === "^") {
      const shift = t === "_" ? ("sub" as const) : ("sup" as const);
      const text = flat(argument());
      const map = shift === "sub" ? SUB : SUP;
      if (text === "∘" || text === "°") return [{ text: "°" }];
      if (text && [...text].every((c) => c in map)) return [{ text: [...text].map((c) => map[c]).join("") }];
      return text ? [{ text, shift }] : [];
    }
    if (!t.startsWith("\\")) return [{ text: t }];
    const name = t.slice(1);
    if (name in ACCENTS) {
      const base = argument();
      return base.length ? [...base.slice(0, -1), { ...base[base.length - 1], text: base[base.length - 1].text + ACCENTS[name] }] : [];
    }
    if (name === "frac" || name === "dfrac" || name === "tfrac") {
      const wrap = (s: string) => (s.length > 1 && /[+−\-·×/ ]/.test(s) ? `(${s})` : s);
      const top = wrap(flat(argument()));
      return [{ text: `${top}/${wrap(flat(argument()))}` }];
    }
    if (name === "sqrt") {
      let index = "";
      if (tokens[at] === "[") {
        at++;
        index = flat(sequence("]"));
      }
      const body = flat(argument());
      const root = [...index].map((c) => SUP[c] ?? c).join("");
      return [{ text: `${root}√${body.length > 1 ? `(${body})` : body}` }];
    }
    if (name === "mathbb") {
      const body = flat(argument());
      return [{ text: BLACKBOARD[body] ?? body }];
    }
    if (/^(math|text|operatorname|mbox|boldsymbol)/.test(name)) {
      // Words inside \text keep their spaces.
      if (tokens[at] !== "{") return argument();
      at++;
      let depth = 0;
      let out = "";
      while (at < tokens.length && !(tokens[at] === "}" && depth === 0)) {
        if (tokens[at] === "{") depth++;
        else if (tokens[at] === "}") depth--;
        else out += tokens[at];
        at++;
      }
      at++;
      return [{ text: out }];
    }
    if (name === "left" || name === "right") {
      if (tokens[at] === ".") at++;
      return [];
    }
    if (name === "placeholder") {
      argument();
      return [{ text: "□" }];
    }
    if (name in SYMBOLS) return [{ text: SYMBOLS[name] }];
    return [{ text: `\u2009${name}\u2009` }]; // sin, cos, log, lim…: set apart, as math does
  };

  const sequence = (end?: string): Run[] => {
    const out: Run[] = [];
    while (at < tokens.length) {
      const t = tokens[at++];
      if (t === end) break;
      out.push(...token(t));
    }
    return out;
  };

  const runs = merge(sequence()).map((r) => ({ ...r, text: r.text.replace(/[ \u2009]+/g, " ") }));
  if (runs.length) {
    runs[0].text = runs[0].text.replace(/^ /, "");
    runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/ $/, "");
  }
  return runs.filter((r) => r.text);
}

function merge(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    if (!r.text) continue;
    if (last && last.shift === r.shift) last.text += r.text;
    else out.push({ ...r });
  }
  return out;
}

export function labelRuns(label: string): Run[] {
  return merge(parseLabel(label).flatMap((p) => (p.math ? latexRuns(p.value) : [{ text: p.value }])));
}

/** The label as one plain line (Navigator, screen readers). */
export function labelText(label: string): string {
  return labelRuns(label)
    .map((r) => (r.shift === "sub" ? `_${r.text}` : r.shift === "sup" ? `^${r.text}` : r.text))
    .join("");
}
