// Search inside equations (Navigator). Matches what's written in the formula,
// and also the words you'd use to find it: "integral" finds \int because the
// command table (spec/commands.json) says what "Integral" inserts. Your own
// commands count too: "kepler" finds the equations that have its shape.
import spec from "../../spec/commands.json";
import { PLACEHOLDER } from "./slots";
import { userCommands, type UserCommand } from "./userCommands";

interface Word {
  /** Lower-case name or trigger, e.g. "integral", "int". */
  word: string;
  /** The LaTeX command it inserts, e.g. "\int". */
  token: string;
}

/** The first \command in a template: "\int_{#0}^{#1}#2" -> "\int". Layout words like \left are skipped. */
function tokenOf(latex: string): string | null {
  for (const m of latex.matchAll(/\\[a-zA-Z]+/g)) {
    if (m[0] !== "\\left" && m[0] !== "\\right") return m[0];
  }
  return null;
}

const WORDS: Word[] = spec.commands.flatMap((c) => {
  const token = tokenOf(c.latex);
  return token ? [{ word: c.name.toLowerCase(), token }, { word: c.trigger.toLowerCase(), token }] : [];
});

/** Shorter than this, a term only matches the written LaTeX, so "in" doesn't match every integral. */
const MIN_WORD_LENGTH = 3;

function termMatches(latex: string, lower: string, term: string): boolean {
  if (lower.includes(term)) return true;
  if (term.length < MIN_WORD_LENGTH) return false;
  return (
    WORDS.some((w) => w.word.includes(term) && hasToken(latex, w.token)) ||
    userCommands.getSnapshot().some((c) => `${c.code} ${c.name}`.toLowerCase().includes(term) && hasShape(latex, c))
  );
}

/** Braces and spaces come and go as slots are filled (x^{□} becomes x^2), so they don't count. */
const bare = (latex: string): string => latex.replace(/[{}\s]/g, "");

/** Could this command have made this formula? Its parts are all there, in order, with anything in the slots. */
export function hasShape(latex: string, command: Pick<UserCommand, "latex">): boolean {
  const parts = command.latex.split(PLACEHOLDER).map(bare).filter(Boolean);
  const text = bare(latex);
  let from = 0;
  for (const part of parts) {
    const at = text.indexOf(part, from);
    if (at < 0) return false;
    from = at + part.length;
  }
  return parts.length > 0;
}

/** "\int" is in "\int_0^1" but not in "\integer" or "\intercal"'s longer name. */
function hasToken(latex: string, token: string): boolean {
  const at = latex.indexOf(token);
  if (at < 0) return false;
  return !/[a-zA-Z]/.test(latex.charAt(at + token.length)) || hasToken(latex.slice(at + 1), token);
}

/** True if every word you typed matches the equation. An empty search matches everything. */
export function equationMatches(latex: string, query: string): boolean {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const lower = latex.toLowerCase();
  return terms.every((t) => termMatches(latex, lower, t));
}
