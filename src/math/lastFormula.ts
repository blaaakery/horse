// "The formula you're in", for "Make a command from this formula".
//
// The button for it is in the sidebar, and by the time it runs the caret may
// have left the page (you tabbed to it, or clicked a box on the way). So the
// last math field that had the keyboard is remembered. A formula selected as a
// whole on the page wins, since that's the one you're pointing at.
import type { MathfieldElement } from "./mathlive";

/** Fields marked with this aren't remembered (the command form's own field). */
export const NOT_A_SOURCE = "data-command-field";

let last: MathfieldElement | null = null;

if (typeof document !== "undefined") {
  document.addEventListener(
    "focusin",
    (e) => {
      const el = e.target;
      if (el instanceof HTMLElement && el.tagName === "MATH-FIELD" && !el.closest(`[${NOT_A_SOURCE}]`)) {
        last = el as MathfieldElement;
      }
    },
    true,
  );
}

/** The last formula you were typing in, if it's still on screen. */
export function lastMathField(): MathfieldElement | null {
  return last?.isConnected ? last : null;
}

/** The LaTeX of the selected formula, or the one you were last in. Null if there's none, or it's empty. */
export function currentFormula(): string | null {
  const selected = document.querySelector<MathfieldElement>(".is-selected > math-field");
  const field = selected ?? lastMathField();
  return field && field.value.trim() !== "" ? field.value : null;
}
