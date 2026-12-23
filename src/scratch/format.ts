// How an answer is written: five significant digits, × 10ⁿ when it's very big
// or very small, a true minus sign, and no float noise.

const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const superscript = (n: number) => (n < 0 ? "⁻" : "") + [...String(Math.abs(n))].map((c) => SUPER[Number(c)]).join("");

export interface Written {
  /** For the pane: "6.674 × 10⁻¹¹". */
  text: string;
  /** For a formula: "6.674\times10^{-11}". */
  latex: string;
}

export function formatNumber(v: number): Written {
  if (v === 0) return { text: "0", latex: "0" };
  const size = Math.abs(v);
  const whole = size >= 0.5 && size < 1e6 && Math.abs(v - Math.round(v)) <= 1e-10 * Math.max(1, size);
  if (!whole && (size >= 999_999.5 || size < 1e-4)) {
    const [m, e] = v.toExponential(4).split("e") as [string, string];
    const mantissa = String(Number(m));
    const exp = Number(e);
    return {
      text: `${mantissa.replace("-", "−")} × 10${superscript(exp)}`,
      latex: `${mantissa}\\times10^{${exp}}`,
    };
  }
  if (whole && size >= 999_999.5) return formatNumber(v * (1 + 1e-9));
  const digits = whole ? String(Math.round(v)) : String(Number(v.toPrecision(Math.max(5, Math.floor(Math.log10(size)) + 1))));
  return { text: digits.replace("-", "−"), latex: digits };
}
