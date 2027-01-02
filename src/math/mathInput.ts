// How a horse math field answers the keyboard (docs/MATH_INPUT.md): autocomplete,
// slots, the exponent shortcut, Space, Esc, Backspace and ⌘↑.
//
// Formulas on the page and lines in the scratch pane both use this, so typing
// feels exactly the same in both. What differs is only what happens *around*
// the field (where the caret goes when you leave, what Enter does), and that
// comes in through MathInputHost.
import { splitMath } from "./latexPaste";
import { suggestionList } from "../ui/SuggestionList";
import { TRIGGERS } from "./commands";
import { showEditBox } from "./editBox";
import { afterAutoExponent, isDigitKey, isVariableAtom } from "./exponent";
import { MathAutocomplete } from "./mathAutocomplete";
import { MathSlots } from "./mathSlots";
import type { MathfieldElement } from "./mathlive";
import { buildTree, outerStructure } from "./structure";
import { mod, onlyMod } from "../platform";

export type Way = "forward" | "backward";

export interface MathInputHost {
  /** The formula changed (typing, an insert, undo). */
  changed(): void;
  /** The caret or selection moved, or the formula changed. For the structure pane. */
  caretMoved?(): void;
  /** Leave the field, with the caret after it ("forward") or before it. */
  leave(way: Way): void;
  /** An arrow key ran past the edge of the formula. */
  moveOut(way: Way): void;
  /** Enter, with no suggestion list open and no modifier held. */
  enter(): void;
  /** ⌘M. */
  toggleMode(): void;
  /** Backspace with nothing left before the caret. */
  backspaceAtStart(): void;
  /** Space at the very end of the formula, outside any slot. True if it was used. */
  spaceAtEnd(): boolean;
  /** Keys only this kind of field knows, before the shared ones. True if it was used. */
  key?(e: KeyboardEvent): boolean;
  /** Should a digit typed now become an exponent (x2 -> x²)? Default yes. */
  digitIsExponent?(): boolean;
}

export interface MathInput {
  readonly slots: MathSlots;
  readonly autocomplete: MathAutocomplete;
  /** The value was replaced from outside (undo of the document): forget slots and don't autocomplete it. */
  replaced(): void;
  destroy(): void;
}

const plain = (e: KeyboardEvent): boolean => !e.metaKey && !e.ctrlKey && !e.altKey;

/** Is the caret right after a variable, with nothing selected? Then a digit is its exponent. */
function startsExponent(mf: MathfieldElement): boolean {
  const p = mf.position;
  if (p < 1 || !mf.selection.ranges.every(([a, b]) => a === b)) return false;
  return isVariableAtom(mf.getValue(p - 1, p, "latex"));
}

/** ⌘↑: select the structure the caret is in; again, the one around it. */
function selectOutward(mf: MathfieldElement): void {
  const [from, to] = mf.selection.ranges[0] ?? [mf.position, mf.position];
  const [a, b] = outerStructure(buildTree(mf, ""), from === to ? mf.position : from, from === to ? mf.position : to);
  mf.selection = { ranges: [[a, b]], direction: "forward" };
}

/**
 * MathLive types through a hidden editable box, which only takes letters if
 * the browser's own cursor is in it. If something cleared that cursor (click a
 * formula and press a key before the click has settled), the formula looks
 * focused but every letter is lost. So before each key, put it back if it's gone.
 */
function wakeKeyboard(mf: MathfieldElement): void {
  const box = mf.shadowRoot?.activeElement;
  const selection = document.getSelection();
  if (!box || !selection || selection.rangeCount > 0) return;
  // Chromium won't type at a cursor in a completely empty box, so give it an
  // invisible character to stand next to. MathLive empties the box itself.
  const text = document.createTextNode("\u200b");
  box.replaceChildren(text);
  selection.setBaseAndExtent(text, 0, text, 0);
}

const ABS = TRIGGERS.find((t) => t.trigger === "abs");

/**
 * `|`: opens |□|, and typed again inside one, closes it by stepping out.
 * Left to MathLive, this key drops into its raw-LaTeX mode and the formula
 * saves as nothing at all.
 */
function bar(mf: MathfieldElement, open: () => void): void {
  // A structure's own item comes after everything inside it, one level less
  // deep: going right from the caret meets each one we're inside, in order.
  let depth = mf.getElementInfo(mf.position)?.depth ?? 0;
  for (let k = mf.position + 1; mf.selectionIsCollapsed && k <= mf.lastOffset; k++) {
    const item = mf.getElementInfo(k);
    if (item?.depth === undefined || item.depth >= depth) continue;
    depth = item.depth;
    if (/^\\left(\||\\vert)/.test(item.latex ?? "")) {
      mf.position = k;
      return;
    }
  }
  open();
}

export function attachMathInput(mf: MathfieldElement, host: MathInputHost): MathInput {
  const slots = new MathSlots(mf);
  showEditBox(mf, (p) => slots.slotAt(p));
  const changed = () => {
    host.changed();
    host.caretMoved?.();
  };
  const autocomplete = new MathAutocomplete(mf, suggestionList(), changed, slots);

  // Sent by MathLive right before each change, so slots can follow edits.
  mf.addEventListener("beforeinput", () => slots.beforeEdit());
  mf.addEventListener("input", (e) => {
    autocomplete.onInput(e as InputEvent);
    slots.restyle();
    host.changed();
    host.caretMoved?.();
  });
  mf.addEventListener("selection-change", () => host.caretMoved?.());

  // → past the end or ← before the start leaves in that direction. ↓ and ↑
  // fire when there's no lower or upper part left to move to (a fraction's
  // denominator, an integral's lower bound, or a plain formula): they're
  // the quick hop over a formula, ↓ to its end and ↑ to its start (D-016).
  mf.addEventListener("move-out", (e) => {
    const dir = e.detail.direction;
    e.preventDefault();
    host.moveOut(dir === "forward" || dir === "downward" ? "forward" : "backward");
  });

  // True while an exponent opened by the digit shortcut is waiting for its digits.
  let autoExponent = false;
  mf.addEventListener("pointerdown", () => (autoExponent = false));
  mf.addEventListener("blur", () => (autoExponent = false));

  const onKey = (e: KeyboardEvent): void => {
    const used = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    wakeKeyboard(mf);
    // First, act on any letters typed a moment ago that MathLive hasn't
    // reported yet (a fast `int` + Tab must insert ∫ before Tab runs).
    autocomplete.flush();
    // Before MathLive changes anything, so slots can follow the edit.
    slots.beforeKey();
    if (e.key === "ArrowUp" && onlyMod(e) && !e.shiftKey) {
      used();
      autocomplete.close();
      autoExponent = false;
      return selectOutward(mf);
    }
    // The suggestion list gets first pick (Tab, Enter, ↑↓, Esc while open).
    if (autocomplete.onKeyDown(e)) return used();
    if (host.key?.(e)) return used();
    // A backslash would drop into MathLive's raw-LaTeX mode, where commands
    // are pasted in as text. horse has no LaTeX typing (PRODUCT.md), so ignore it.
    if (e.key === "\\" && plain(e)) return used();
    if (e.key === "|" && plain(e)) {
      used();
      autoExponent = false;
      return bar(mf, () => ABS && autocomplete.insertAtCaret(ABS));
    }
    // MathLive's default Esc switches to raw-LaTeX typing; horse's Esc leaves.
    if (e.key === "Escape") {
      used();
      return host.leave("forward");
    }
    // The suggestion list already took its Enter above, so this one only runs
    // when no list is open. Shift/⌘-Enter are left alone.
    if (e.key === "Enter" && !e.shiftKey && plain(e)) {
      used();
      return host.enter();
    }
    if (mod(e) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "m") {
      used();
      return host.toggleMode();
    }
    // Space / Shift-Space (or Tab / Shift-Tab) move between slots
    // (MATH_INPUT.md "Structures and slots", D-010). Outside any slot,
    // Space falls through and still separates words ("r theta").
    if ((e.key === " " || e.key === "Tab") && plain(e) && slots.tab(e.shiftKey ? -1 : 1)) return used();
    // An exponent opened by a digit after a variable (x2) takes only
    // digits and closes on the next key: x2+1 is x²+1 (D-013).
    if (autoExponent) {
      const step = afterAutoExponent(e);
      if (step === "exit" || step === "exit-consume") {
        mf.executeCommand("moveAfterParent");
        slots.beforeKey(); // the caret moved; the key's edit starts from here
      }
      if (step !== "stay" && step !== "ignore") autoExponent = false;
      if (step === "exit-consume") return used();
    }
    // A digit right after a variable is its exponent (x2 -> x²). The
    // command opens the exponent; the key itself then types into it.
    if (isDigitKey(e.key) && !e.shiftKey && plain(e) && startsExponent(mf) && (host.digitIsExponent?.() ?? true)) {
      mf.executeCommand("moveToSuperscript");
      autoExponent = true;
    }
    // Backspace with nothing left to delete before the cursor (the very
    // start of the formula, or a formula you just opened) backs out (D-012).
    if (
      e.key === "Backspace" && !e.shiftKey && plain(e) &&
      mf.position === 0 &&
      mf.selection.ranges.every(([a, b]) => a === b)
    ) {
      used();
      return host.backspaceAtStart();
    }
    // Space at the very end of the formula (not in any slot) is "done" (D-011).
    if (e.key === " " && !e.shiftKey && plain(e) && mf.position === mf.lastOffset && host.spaceAtEnd()) used();
  };
  // Capture phase: runs before MathLive's own key handling.
  mf.addEventListener("keydown", onKey, { capture: true });
  // Pasting a sentence with a formula in it: the words become text, and the
  // formula a formula, instead of both landing as LaTeX source.
  const onPaste = (e: ClipboardEvent) => {
    const pieces = splitMath(e.clipboardData?.getData("text/plain") ?? "");
    if (pieces.every((p) => p.kind === "text")) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const words = (t: string) => `\\text{${t.replace(/\s+/g, " ").replace(/[\\{}$%#&_^~]/g, "")}}`;
    slots.beforeEdit();
    mf.insert(pieces.map((p) => (p.kind === "text" ? words(p.text) : p.latex)).join(""), { format: "latex", mode: "math" });
    changed();
  };
  mf.addEventListener("paste", onPaste, { capture: true });

  mf.addEventListener("blur", () => {
    autocomplete.close();
    // Positions can change while we're away (undo in the document), so
    // start fresh next time.
    slots.reset();
  });

  return {
    slots,
    autocomplete,
    replaced() {
      slots.reset();
      autocomplete.markSeen();
    },
    destroy: () => autocomplete.close(),
  };
}
