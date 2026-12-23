// The LaTeX symbol names horse (and pasted LaTeX) can produce, as the Unicode
// character each one stands for. Used by the Word export (omml.ts) and the
// plain-text fallbacks; LaTeX export uses it backwards for typed symbols.

/** Is `name` really in the table (not something every object has, like "constructor")? */
export const has = (table: object, name: string): boolean => Object.prototype.hasOwnProperty.call(table, name);

/** Ordinary symbols, relations and operators. */
export const SYMBOLS: Readonly<Record<string, string>> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε", zeta: "ζ", eta: "η",
  theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π",
  varpi: "ϖ", rho: "ρ", varrho: "ϱ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ", phi: "ϕ",
  varphi: "φ", chi: "χ", psi: "ψ", omega: "ω", omicron: "ο",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ",
  Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  infty: "∞", pm: "±", mp: "∓", approx: "≈", partial: "∂", nabla: "∇", odot: "⊙", oplus: "⊕",
  otimes: "⊗", times: "×", div: "÷", cdot: "⋅", ast: "∗", star: "⋆", circ: "∘", bullet: "∙",
  ne: "≠", neq: "≠", le: "≤", leq: "≤", ge: "≥", geq: "≥", ll: "≪", gg: "≫", equiv: "≡", sim: "∼",
  simeq: "≃", cong: "≅", propto: "∝", perp: "⊥", parallel: "∥", angle: "∠", measuredangle: "∡",
  triangle: "△", forall: "∀", exists: "∃", nexists: "∄", neg: "¬", lnot: "¬", Rightarrow: "⇒",
  Leftarrow: "⇐", Leftrightarrow: "⇔", implies: "⟹", iff: "⟺", Longrightarrow: "⟹",
  therefore: "∴", because: "∵", in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆",
  supset: "⊃", supseteq: "⊇", cup: "∪", cap: "∩", setminus: "∖", emptyset: "∅", varnothing: "∅",
  wedge: "∧", land: "∧", vee: "∨", lor: "∨", rightarrow: "→", to: "→", leftarrow: "←", gets: "←",
  leftrightarrow: "↔", uparrow: "↑", downarrow: "↓", mapsto: "↦", longrightarrow: "⟶",
  longleftarrow: "⟵", hookrightarrow: "↪", rightleftharpoons: "⇌", hbar: "ℏ", ell: "ℓ", Re: "ℜ",
  Im: "ℑ", aleph: "ℵ", wp: "℘", imath: "ı", jmath: "ȷ", prime: "′", degree: "°", cdots: "⋯",
  ldots: "…", dots: "…", vdots: "⋮", ddots: "⋱", mid: "∣", nmid: "∤", colon: ":", backslash: "\\",
  square: "□", Box: "□", checkmark: "✓", dagger: "†", S: "§", pounds: "£", euro: "€",
  differentialD: "d", exponentialE: "e", imaginaryI: "i", imaginaryJ: "j",
  "{": "{", "}": "}", "%": "%", "#": "#", "&": "&", $: "$", _: "_",
};

/** Delimiters that open a pair, close a pair, or (with \left) either. */
export const OPENERS: Readonly<Record<string, string>> = {
  lfloor: "⌊", lceil: "⌈", lbrace: "{", lbrack: "[", langle: "⟨", lVert: "‖", lvert: "|", "{": "{",
};
export const CLOSERS: Readonly<Record<string, string>> = {
  rfloor: "⌋", rceil: "⌉", rbrace: "}", rbrack: "]", rangle: "⟩", rVert: "‖", rvert: "|", "}": "}",
};
export const DELIMITERS: Readonly<Record<string, string>> = { ...OPENERS, ...CLOSERS, vert: "|", Vert: "‖", "|": "‖" };

export const BIG_OPERATORS: Readonly<Record<string, string>> = {
  int: "∫", iint: "∬", iiint: "∭", oint: "∮", sum: "∑", prod: "∏", coprod: "∐", bigcup: "⋃",
  bigcap: "⋂", bigoplus: "⨁", bigotimes: "⨂", bigvee: "⋁", bigwedge: "⋀",
};

/** Upright function names; the value says whether a subscript sits underneath (like lim). */
export const FUNCTIONS: Readonly<Record<string, boolean>> = {
  sin: false, cos: false, tan: false, sec: false, csc: false, cot: false, arcsin: false, arccos: false,
  arctan: false, sinh: false, cosh: false, tanh: false, coth: false, log: false, ln: false, lg: false,
  exp: false, deg: false, dim: false, ker: false, arg: false, hom: false, lim: true, max: true,
  min: true, det: true, gcd: true, sup: true, inf: true, limsup: true, liminf: true, Pr: true,
};

export const ACCENTS: Readonly<Record<string, string>> = {
  vec: "\u20d7", overrightarrow: "\u20d7", overleftarrow: "\u20d6", hat: "\u0302", widehat: "\u0302",
  bar: "\u0305", dot: "\u0307", ddot: "\u0308", dddot: "\u20db", tilde: "\u0303", widetilde: "\u0303",
  check: "\u030c", breve: "\u0306", acute: "\u0301", grave: "\u0300", mathring: "\u030a",
};

export const SPACES: Readonly<Record<string, string>> = {
  ",": "\u2009", ":": "\u205f", ">": "\u205f", ";": "\u2004", " ": "\u00a0", quad: "\u2003",
  qquad: "\u2003\u2003", enspace: "\u2002", thinspace: "\u2009",
};

/** Commands that only change TeX's layout: nothing to show for them. */
export const IGNORED: ReadonlySet<string> = new Set([
  "!", "displaystyle", "textstyle", "scriptstyle", "scriptscriptstyle", "limits", "nolimits",
  "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr", "biggl", "biggr", "Biggl", "Biggr",
  "tiny", "small", "normalsize", "large", "Large", "LARGE", "huge", "Huge", "nonumber", "notag", "relax",
]);
