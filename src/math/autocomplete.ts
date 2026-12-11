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
   * `after`: letters typed after the name that stay as they are. The
   * `length` letters end just before them ("pir" -> π then "r").
   */
  | { kind: "insert"; trigger: Trigger; length: number; mergeBefore?: boolean; after?: string };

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

  // Rule 5 (D-009): once the whole word is typed and nothing longer starts
  // with it, there's nothing left to choose, so insert at once. `int` -> ∫,
  // but `in` waits (int, inf). ⌘Z right after brings the letters back.
  const items = match(run, triggers);
  const exact = items.find((t) => t.trigger === run); // best by priority
  const longer = triggers.some((t) => t.trigger !== run && t.trigger.startsWith(run));
  if (exact && !longer) return { kind: "insert", trigger: exact, length: run.length };

  // Rule 2: show the list once the run is at least 2 letters and something matches.
  if (items.length > 0) return run.length >= 2 ? { kind: "list", items } : NONE;

  // A Greek name at the end of the run becomes its letter: "rtheta" -> rθ.
  // Needed inside slots, where Space moves on instead of splitting words.
  const greek = greekAtEnd(run, triggers);
  if (greek) return { kind: "insert", trigger: greek, length: greek.trigger.length };

  // A command word at the end of the run: "2xint" is 2x then ∫. Space can't
  // separate them inside a slot, so the word has to be spotted without it.
  const cmd = commandAtEnd(run, triggers);
  if (cmd) return { kind: "insert", trigger: cmd, length: cmd.trigger.length };

  // Function names become upright on their own, with no list. Checked on
  // the end of the run, so "xsin" becomes x·sin.
  const fn = functionAtEnd(run, triggers);
  if (fn) return { kind: "insert", trigger: fn, length: fn.trigger.length };

  // Typed too fast for the check after each letter: "pir" arrives at once.
  // The run spells nothing, so a Greek name inside it is finished: π, then r.
  const inner = greekInside(run, triggers);
  return inner ?? NONE;
}

/** The last Greek name inside a run that spells nothing ("pir" -> pi + "r"). */
function greekInside(run: string, triggers: readonly Trigger[]): Decision | null {
  if (match(run, triggers).length > 0) return null;
  for (let end = run.length - 1; end >= 2; end--) {
    const head = run.slice(0, end);
    const t = greekAtEnd(head, triggers) ?? triggers.find((g) => g.kind === "greek" && g.trigger === head);
    if (t) return { kind: "insert", trigger: t, length: t.trigger.length, after: run.slice(end) };
  }
  return null;
}

/**
 * The Greek letter whose name the run ends with, if it's safe to insert now.
 * Longest name wins ("xtheta" is x·θ, not xth·η). It waits while the end of
 * the run could still grow into a longer name: "xepsi" ends with "psi", but
 * "epsi" may become "epsilon", so nothing happens yet.
 */
export function greekAtEnd(run: string, triggers: readonly Trigger[]): Trigger | null {
  return wordAtEnd(run, triggers, (t) => t.kind === "greek");
}

/** Shorter command words (pm) could appear inside ordinary variable names, so they stay list-only. */
const MIN_COMMAND_SUFFIX = 3;

/**
 * The command word the run ends with, after other letters: "xint" -> x, ∫.
 * Same rules as D-009: only a word nothing longer starts with ("int" yes,
 * "in" no), and it waits while the end could still grow into a longer word.
 */
export function commandAtEnd(run: string, triggers: readonly Trigger[]): Trigger | null {
  return wordAtEnd(
    run,
    triggers,
    (t) =>
      t.kind === "command" &&
      t.listed &&
      t.trigger.length >= MIN_COMMAND_SUFFIX &&
      !triggers.some((o) => o.listed && o.trigger !== t.trigger && o.trigger.startsWith(t.trigger)),
  );
}

/** The longest eligible trigger the run ends with, unless the end could still become a longer word. */
function wordAtEnd(run: string, triggers: readonly Trigger[], eligible: (t: Trigger) => boolean): Trigger | null {
  let best: Trigger | null = null;
  for (const t of triggers) {
    if (!eligible(t) || t.trigger.length >= run.length || !run.endsWith(t.trigger)) continue;
    if (!best || t.trigger.length > best.trigger.length) best = t;
  }
  if (!best) return null;
  for (let len = best.trigger.length + 1; len < run.length; len++) {
    const tail = run.slice(run.length - len);
    if (triggers.some((t) => t.listed && t.trigger !== tail && t.trigger.startsWith(tail))) return null;
  }
  return best;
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

export interface Replacement {
  /** How many atoms before the caret to replace, e.g. 2 for "->". */
  length: number;
  latex: string;
}

/**
 * MathLive writes some single symbols with a backslash ("~" is "\\~");
 * the replacement table uses the plain character.
 */
const plain = (atom: string) => atom.replace(/^\\(?=[^A-Za-z]$)/, "");

/**
 * Instant replacements (`*` -> ·, `->` -> →, `<=` -> ≤…). `before` is the
 * LaTeX of each atom before the caret, oldest first. Longest key wins, so
 * a table with both "-" and "->" would still work.
 */
export function replacementAt(before: readonly string[], table: Readonly<Record<string, string>>): Replacement | null {
  const keys = Object.keys(table).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (key.length > before.length) continue;
    const tail = before.slice(before.length - key.length).map(plain).join("");
    if (tail === key) return { length: key.length, latex: table[key] };
  }
  return null;
}
