// A formula as one short line of ordinary characters, for a graph's legend
// (an SVG can't hold a math field). Pure.
const SYMBOLS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ",
  kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", phi: "φ", varphi: "φ",
  chi: "χ", psi: "ψ", omega: "ω", Delta: "Δ", Omega: "Ω", Phi: "Φ",
  cdot: "·", times: "×", le: "≤", leq: "≤", ge: "≥", geq: "≥", lt: "<", gt: ">", pm: "±", infty: "∞", circ: "°",
};
const RAISED: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻", "−": "⁻", n: "ⁿ", x: "ˣ" };

const wrap = (s: string) => (/^[\w.α-ωπθ]+$/.test(s) ? s : `(${s})`);

export function plainMath(latex: string, max = 28): string {
  let s = latex
    .replace(/\\left(?![a-z])|\\right(?![a-z])|\\[,;:! ]|\\displaystyle/g, "")
    // MathLive writes \frac1x and \sqrt2; give each part its braces.
    .replace(/(\\[dt]?frac)\s*([\da-zA-Z])/g, "$1{$2}")
    .replace(/(\\[dt]?frac\{[^{}]*\})\s*([\da-zA-Z])/g, "$1{$2}")
    .replace(/\\sqrt\s*([\da-zA-Z])/g, "\\sqrt{$1}");
  // Innermost braces first, so nesting works.
  for (let i = 0; i < 8; i++) {
    const before = s;
    s = s
      .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a: string, b: string) => `${wrap(a)}/${wrap(b)}`)
      .replace(/\\sqrt\{([^{}]*)\}/g, (_, a: string) => `√${wrap(a)}`)
      .replace(/\^\{([^{}]*)\}/g, (_, a: string) => ([...a].every((c) => c in RAISED) ? [...a].map((c) => RAISED[c]).join("") : `^${wrap(a)}`))
      .replace(/\^([0-9n])/g, (_, c: string) => RAISED[c]!)
      .replace(/_\{([^{}]*)\}/g, "_$1");
    if (s === before) break;
  }
  s = s
    .replace(/\\([a-zA-Z]+)\s?/g, (_, name: string, at: number, all: string) => {
      // "a sin x", not "asin x", which is another function.
      const gap = /[\w)}]/.test(all[at - 1] ?? "") ? " " : "";
      return SYMBOLS[name] ?? `${gap}${name} `;
    })
    .replace(/\\([{}])/g, "$1")
    .replace(/[{}]/g, "")
    .replace(/-/g, "−")
    .replace(/\s+/g, " ")
    .trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
