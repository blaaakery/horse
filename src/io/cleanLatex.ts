// A formula's LaTeX as other programs can read it, for the LaTeX and Markdown
// exports: empty slots dropped, MathLive's own command names replaced.

const MATHLIVE_ONLY: Readonly<Record<string, string>> = {
  differentialD: "d",
  capitalDifferentialD: "D",
  exponentialE: "e",
  imaginaryI: "i",
  imaginaryJ: "j",
};

/** The index of the `}` closing the `{` at `open`, or -1. */
function closingBrace(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === "\\") i++;
    else if (s[i] === "{") depth++;
    else if (s[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

/** `\placeholder{}` goes; anything typed inside one stays. */
function dropPlaceholders(latex: string): string {
  let out = latex;
  for (;;) {
    const m = /\\placeholder(?![a-zA-Z])(\[[^\]]*\])?/.exec(out);
    if (!m) return out;
    const after = m.index + m[0].length;
    const end = out[after] === "{" ? closingBrace(out, after) : -1;
    const inside = end < 0 ? "" : out.slice(after + 1, end);
    // Braces stay so that "x^\placeholder{}" doesn't turn into a dangling "x^".
    out = `${out.slice(0, m.index)}{${inside}}${out.slice(end < 0 ? after : end + 1)}`;
  }
}

export function cleanLatex(latex: string): string {
  return dropPlaceholders(latex)
    .replace(/\{\{\}\}/g, "{}")
    .replace(/(?<!\\)[_^]\{\}/g, " ") // an empty bound or exponent goes altogether
    .replace(/\\(differentialD|capitalDifferentialD|exponentialE|imaginaryI|imaginaryJ)(?![a-zA-Z])/g, (_, n: string) => MATHLIVE_ONLY[n])
    .trim();
}

/** Is there anything to show once empty slots are gone? */
export function isEmptyMath(latex: string): boolean {
  return cleanLatex(latex).replace(/[{}\s^_]/g, "") === "";
}
