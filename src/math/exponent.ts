// A digit typed right after a variable is its exponent: x2 -> x², and more
// digits stay in it (x12 -> x¹²). A digit before a variable is a plain number
// (2x). Nobody writes a constant after a variable when they're multiplied, so
// the shortcut costs nothing (D-013). Pure, so it can be tested without MathLive.
import { TRIGGERS, type Trigger } from "./commands";

/** The keys that start an exponent. Shifted digits arrive as symbols, so they never match. */
export const isDigitKey = (key: string): boolean => /^[0-9]$/.test(key);

const GREEK_VARIABLES: ReadonlySet<string> = new Set(
  TRIGGERS.filter((t: Trigger) => t.kind === "greek").map((t) => t.latex),
);

/**
 * Is the atom before the caret a variable: one Latin letter (x) or a Greek
 * letter (\theta)? Numbers, operators, brackets, upright functions (\sin) and
 * whole structures are not, and neither is a letter that already carries an
 * exponent or subscript (its LaTeX is longer than the letter).
 */
export function isVariableAtom(latex: string): boolean {
  return /^[A-Za-z]$/.test(latex) || GREEK_VARIABLES.has(latex);
}
