// MathLive setup: one place that decides how every math field behaves.
import { MathfieldElement } from "mathlive";
// Bundled by Vite, so the math fonts work offline and inside the app package.
import "mathlive/fonts.css";
import { watchArrows } from "./vectorArrow";
import { mathSettings, onMathSettings } from "./mathSettings";

// Fonts come from the CSS import above, so MathLive shouldn't try to load
// its own copy. Keypress sounds are off: clicks while typing are a distraction.
// (The check is for unit tests in Node, where MathLive has no field to configure.)
if (typeof MathfieldElement !== "undefined") {
  MathfieldElement.fontsDirectory = null;
  MathfieldElement.soundsDirectory = null;
}

export type { MathfieldElement };

/**
 * A math field configured for horse:
 * - no on-screen keyboard, menu or pop-over: horse is keyboard-first and has
 *   its own toolbar and menus;
 * - no MathLive inline shortcuts: its defaults turn `int` into ∫ instantly,
 *   which would break D-006 (Esc must be able to keep the letters `int`).
 *   horse's own autocomplete from spec/commands.json replaces them.
 */
export function createMathField(latex: string): MathfieldElement {
  const mf = new MathfieldElement();
  // These are stored until the field is on the page, so they're safe to set now.
  mf.mathVirtualKeyboardPolicy = "manual";
  mf.popoverPolicy = "off";
  mf.smartMode = false;
  // MathLive jumps out of an exponent after one digit; MATH_INPUT.md test
  // case 5 wants the caret to stay in it (r^2 then Tab or → to leave).
  mf.smartSuperscript = false;
  mf.value = latex;

  // These throw "Mathfield not mounted" if set earlier, so wait for MathLive's
  // `mount` event (fired when the field is attached to the page).
  mf.addEventListener(
    "mount",
    () => {
      mf.menuItems = [];
      mf.inlineShortcuts = {};
      // Math panel ▸ Italic variables (the field follows the switch while it's on the page).
      const letters = () => (mf.letterShapeStyle = mathSettings().italicVariables ? "tex" : "upright");
      letters();
      const stopListening = onMathSettings(letters);
      mf.addEventListener("unmount", stopListening, { once: true });
      if (mf.shadowRoot) watchArrows(mf.shadowRoot); // centers \vec's arrow over what's under it
    },
    { once: true },
  );
  return mf;
}

/** Focus a field with the caret at its start or end. */
export function focusMathField(mf: MathfieldElement, where: "start" | "end"): void {
  mf.focus();
  mf.position = where === "start" ? 0 : mf.lastOffset;
}
