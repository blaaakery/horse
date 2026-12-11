// The autocomplete rules from docs/MATH_INPUT.md, as pure functions.
// No DOM and no MathLive here, so every rule can be unit-tested.
import type { Trigger } from "./commands";

/** Suggestions for a run of letters: prefix matches, best first (rule 2). */
export function match(run: string, triggers: readonly Trigger[]): Trigger[] {
  if (run === "") return [];
  return triggers
    .filter((t) => t.listed && t.trigger.startsWith(run))
    .sort(
      (a, b) =>
        Number(b.trigger === run) - Number(a.trigger === run) || // exact first
        b.priority - a.priority || // then priority
        a.trigger.localeCompare(b.trigger), // then alphabetical
    );
}

export type Decision =
  | { kind: "none" }
  | { kind: "list"; items: Trigger[] }
  /**
   * Replace the last `length` letters of the run with `trigger`.
   * `mergeBefore`: also replace the function name just before the run
   * (\sin + "h" -> \sinh).
   */
  | { kind: "insert"; trigger: Trigger; length: number; mergeBefore?: boolean };

export interface Context {
  /** The user pressed Esc for this run: keep it as plain letters (D-006). */
  dismissed?: boolean;
  /** Name of an upright function right before the run, e.g. "sin" for \sin. */
  functionBefore?: string;
}

const NONE: Decision = { kind: "none" };

/** What should happen now that the run of letters before the caret is `run`. */
export function decide(run: string, triggers: readonly Trigger[], ctx: Context = {}): Decision {
  if (run === "" || ctx.dismissed) return NONE;
  const functions = triggers.filter((t) => t.kind === "function");

  // \sin then "h" -> \sinh: a function name typed right after another.
  if (ctx.functionBefore) {
    const merged = functions.find((f) => f.trigger === ctx.functionBefore + run);
    if (merged) return { kind: "insert", trigger: merged, length: run.length, mergeBefore: true };
  }

  // Rule 5: an exact `auto` trigger inserts at once, but only when no longer
  // trigger starts with it and no non-auto command has the same word.
  const exact = triggers.filter((t) => t.trigger === run && t.kind !== "function");
  const auto = exact.find((t) => t.auto);
  const longer = triggers.some((t) => t.trigger !== run && t.trigger.startsWith(run));
  if (auto && !longer && !exact.some((t) => !t.auto)) {
    return { kind: "insert", trigger: auto, length: run.length };
  }

  // Rule 2: show the list once the run is at least 2 letters and something matches.
  const items = match(run, triggers);
  if (items.length > 0) return run.length >= 2 ? { kind: "list", items } : NONE;

  // Function names become upright on their own, with no list. Checked on
  // the end of the run, so "xsin" becomes x·sin.
  const fn = functionAtEnd(run, triggers);
  return fn ? { kind: "insert", trigger: fn, length: fn.trigger.length } : NONE;
}

/** The longest function name the run ends with ("arcsin" over "sin"). */
export function functionAtEnd(run: string, triggers: readonly Trigger[]): Trigger | null {
  let best: Trigger | null = null;
  for (const t of triggers) {
    if (t.kind === "function" && run.endsWith(t.trigger) && (!best || t.trigger.length > best.trigger.length)) {
      best = t;
    }
  }
  return best;
}
