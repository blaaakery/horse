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
  // Letters inside a unit or text group are upright: MathLive writes them \mathrm{s}.
  const plain = latex.replace(/^\\mathrm\{(.)\}$/, "$1");
  return /^[A-Za-z]$/.test(plain) || GREEK_VARIABLES.has(plain);
}

/** What the next key does while a shortcut exponent (from a digit after a variable) is open. */
export type AutoExponentStep =
  /** A digit: it belongs to the exponent. */
  | "stay"
  /** A modifier on its own (the Shift of a `+`): wait for the real key. */
  | "ignore"
  /** A character: close the exponent, then let the key type after it. */
  | "exit"
  /** Space: close the exponent and nothing else (the same as Space always did). */
  | "exit-consume"
  /** Backspace, arrows, ⌘Z, Enter…: the user is steering, so stop auto-closing. */
  | "forget";

/**
 * The exponent from `x2` takes only the digits you type, then closes itself
 * on the next key, so `x2+1` is x²+1 with no Space (D-013). An exponent typed
 * with `^` is not covered: it still stays open until Space or →.
 */
export function afterAutoExponent(e: Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey">): AutoExponentStep {
  if (["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(e.key)) return "ignore";
  if (e.metaKey || e.ctrlKey || e.altKey) return "forget";
  if (isDigitKey(e.key)) return "stay";
  if (e.key === " ") return "exit-consume";
  if (e.key.length === 1) return "exit";
  return "forget";
}
