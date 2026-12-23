// The logic behind the `@` equation list: when `@` should open it, and which
// equations it shows for what you've typed after it. Pure, so it's tested.
import type { DisplayEquation } from "../editor/numbering";
import { equationMatches } from "./equationSearch";

/**
 * Should an `@` typed after `before` (the text of the line up to the caret)
 * open the list? Only at the start of a word, so email addresses are left alone.
 */
export function startsReference(before: string): boolean {
  return before === "" || /[\s([{"'“‘—–]$/.test(before);
}

/** A space or another `@` means you're writing something else: close the list. */
export function endsReference(query: string): boolean {
  return /[\s@\ufffc]/.test(query) || query.length > 40;
}

/**
 * The equations to offer: numbered ones first, then the rest, each in page
 * order, filtered by number ("2" or "(2)"), by what's written in the formula,
 * or by a command word ("integral"). Empty formulas are left out.
 */
export function referenceItems(equations: readonly DisplayEquation[], query: string): DisplayEquation[] {
  const written = equations.filter((e) => e.latex.trim() !== "");
  const ordered = [...written.filter((e) => e.n !== null), ...written.filter((e) => e.n === null)];
  const number = /^\(?(\d+)\)?$/.exec(query)?.[1];
  if (number === undefined) return ordered.filter((e) => equationMatches(e.latex, query));
  // A number: that equation first (then (12) for "1"), then formulas with the digits in them.
  const byNumber = ordered.filter((e) => e.n !== null && String(e.n).startsWith(number));
  return [...byNumber, ...ordered.filter((e) => !byNumber.includes(e) && e.latex.includes(number))];
}
