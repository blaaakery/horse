// The number typed for a symbol: "6.674e-11", "6.674×10^-11", "1.99·10^{30}".

/** null for an empty box, undefined if it isn't a number. */
export function parseValue(typed: string): number | null | undefined {
  const text = typed.replace(/\s|\{|\}|\\,/g, "").replace(/−/g, "-");
  if (text === "") return null;
  const m = /^([+-])?(?:(\d+\.?\d*|\.\d+)(?:(?:[eE]|(?:×|x|X|\*|·|\\times|\\cdot)10\^?)([+-]?\d+))?|10\^([+-]?\d+))$/.exec(text);
  if (!m) return undefined;
  const [, sign, digits, exponent, ofTen] = m;
  // Read as one "1.5e8" string, so no rounding creeps in from multiplying.
  const value = Number(`${sign ?? ""}${digits ?? "1"}e${exponent ?? ofTen ?? 0}`);
  return Number.isFinite(value) ? value : undefined;
}

/** Very big and very small numbers are written 6.674e-11, the rest in full. */
export function formatValue(value: number | null): string {
  if (value === null) return "";
  const size = Math.abs(value);
  const text = size !== 0 && (size < 0.01 || size >= 1e9) ? value.toExponential() : String(value);
  return text.replace("e+", "e");
}
