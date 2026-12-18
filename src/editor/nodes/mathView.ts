// The math field inside a math node, shared by inline and display math.
//
// Both kinds are *atoms* in the document: ProseMirror treats the whole formula
// as one unit and never looks inside. On screen it's a MathLive <math-field>,
// which owns every key while it has focus. That split keeps the two editors
// from fighting over the same keystrokes. The two kinds differ only in where
// the caret goes when you leave (leaveInline / leaveDisplay below).
//
// Behavior follows docs/MATH_INPUT.md, "Entering and leaving Math Mode".
import { afterAutoExponent, isDigitKey, isVariableAtom } from "../../math/exponent";
import type { Editor, NodeViewRenderer } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { MathAutocomplete } from "../../math/mathAutocomplete";
import { MathSlots } from "../../math/mathSlots";
import { createMathField, focusMathField, type MathfieldElement } from "../../math/mathlive";
import { suggestionList } from "../../ui/SuggestionList";
import type { ActiveMathField, LeaveDirection, ModeStore } from "../mathMode";

export type MathKind = "inline" | "display";

/** The <math-field> inside the inline math node at `pos`, if it's rendered. */
export function mathFieldAt(view: EditorView, pos: number): MathfieldElement | null {
  const dom = view.nodeDOM(pos);
  return dom instanceof HTMLElement ? dom.querySelector("math-field") : null;
}

/**
 * Move the keyboard into the field at `pos`. Waits for the node view to
 * mount, then keeps trying for a few frames: right after a native menu click
 * the window isn't active yet, and a single focus() is silently dropped
 * (Math ▸ Math Mode inserted a field but never entered it).
 */
export function enterFieldAt(editor: Editor, pos: number, where: "start" | "end", typed = ""): void {
  let tries = 0;
  const attempt = () => {
    if (editor.isDestroyed) return;
    const mf = mathFieldAt(editor.view, pos);
    if (mf) {
      if (mf.hasFocus()) return;
      focusMathField(mf, where);
      if (mf.hasFocus()) {
        // The key that started this formula (math lock, D-030), typed as if
        // into the field, so autocomplete and the special keys see it.
        if (typed) mf.executeCommand(["typedText", typed]);
        return;
      }
    }
    if (++tries < 30) requestAnimationFrame(attempt);
  };
  setTimeout(attempt);
}

/** Is the caret right after a variable, with nothing selected? Then a digit is its exponent. */
function startsExponent(mf: MathfieldElement): boolean {
  const p = mf.position;
  if (p < 1 || !mf.selection.ranges.every(([a, b]) => a === b)) return false;
  return isVariableAtom(mf.getValue(p - 1, p, "latex"));
}

/**
 * Where the caret goes when you leave an inline formula: right after it or
 * right before it, in the same paragraph. An empty formula is just removed.
 */
function leaveInline(view: EditorView, at: number, node: PMNode, direction: LeaveDirection, empty: boolean): void {
  const tr = view.state.tr;
  if (empty) {
    tr.delete(at, at + node.nodeSize);
    tr.setSelection(TextSelection.create(tr.doc, at));
  } else {
    const target = direction === "forward" ? at + node.nodeSize : at;
    tr.setSelection(TextSelection.create(tr.doc, target));
  }
  view.dispatch(tr.scrollIntoView());
}

/**
 * Where the caret goes when you leave a display formula: into the paragraph
 * below it (or above, going backward). If there isn't a text block there, an
 * empty paragraph is made, so there is always a line to type on. An empty
 * display formula turns back into an empty paragraph (this is what undoes `$$`).
 */
function leaveDisplay(view: EditorView, at: number, node: PMNode, direction: LeaveDirection, empty: boolean): void {
  const { state } = view;
  const paragraph = state.schema.nodes.paragraph;
  const tr = state.tr;
  if (empty) {
    const next = tr.doc.resolve(at + node.nodeSize).nodeAfter;
    if (next?.isTextblock && next.childCount === 0) {
      // An empty line is already right below (the document always keeps one
      // at the end): use it instead of leaving two.
      tr.delete(at, at + node.nodeSize);
    } else {
      tr.replaceWith(at, at + node.nodeSize, paragraph.create());
    }
    tr.setSelection(TextSelection.create(tr.doc, at + 1));
  } else if (direction === "forward") {
    const after = at + node.nodeSize;
    if (tr.doc.resolve(after).nodeAfter?.isTextblock) {
      tr.setSelection(TextSelection.create(tr.doc, after + 1));
    } else {
      tr.insert(after, paragraph.create());
      tr.setSelection(TextSelection.create(tr.doc, after + 1));
    }
  } else if (tr.doc.resolve(at).nodeBefore?.isTextblock) {
    tr.setSelection(TextSelection.create(tr.doc, at - 1)); // end of the block above
  } else {
    tr.insert(at, paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, at + 1));
  }
  view.dispatch(tr.scrollIntoView());
}

/**
 * The display formula right below (or above) this formula, if there is one,
 * for the math lock (D-030): there, ↓ / ↑ and Backspace move between formula
 * lines instead of dropping into text. An inline formula only counts if it's
 * the last (or first) thing on its line.
 */
function neighborFormula(view: EditorView, at: number, node: PMNode, kind: MathKind, dir: LeaveDirection): number | null {
  const { doc } = view.state;
  let edge: number;
  if (kind === "display") {
    edge = dir === "forward" ? at + node.nodeSize : at;
  } else {
    const $at = doc.resolve(at);
    const last = $at.index() === $at.parent.childCount - 1;
    const first = $at.index() === 0;
    if (dir === "forward" ? !last : !first) return null;
    edge = dir === "forward" ? $at.after() : $at.before();
  }
  const $edge = doc.resolve(edge);
  const next = dir === "forward" ? $edge.nodeAfter : $edge.nodeBefore;
  if (next?.type.name !== "displayMath") return null;
  return dir === "forward" ? edge : edge - next.nodeSize;
}

export function createMathNodeView(kind: MathKind, modes: ModeStore): NodeViewRenderer {
  return ({ node, getPos, editor }) => {
    let current: PMNode = node;
    const pos = (): number | undefined => (typeof getPos === "function" ? getPos() : undefined);

    const dom = document.createElement(kind === "inline" ? "span" : "div");
    dom.className = kind === "inline" ? "math-inline" : "math-display";
    dom.contentEditable = "false";
    const mf = createMathField(current.attrs.latex as string);
    dom.append(mf);

    const field: ActiveMathField = {
      leave(direction: LeaveDirection) {
        const at = pos();
        if (at === undefined) return;
        const { view } = editor;
        const empty = mf.value.trim() === "";
        // An empty field left behind is just clutter (e.g. a stray `$`).
        (kind === "inline" ? leaveInline : leaveDisplay)(view, at, current, direction, empty);
        view.focus();
      },
      command(name) {
        mf.executeCommand(name);
      },
      insert(trigger) {
        autocomplete.insertAtCaret(trigger);
      },
      latex() {
        return mf.getValue("latex");
      },
    };

    // Math lock (D-030): helpers for moving between formula lines.
    const locked = (): boolean => modes.locked;
    /** Enter the display formula above or below, if there is one. */
    const toNeighbor = (dir: LeaveDirection): boolean => {
      const at = pos();
      if (at === undefined) return false;
      const target = neighborFormula(editor.view, at, current, kind, dir);
      if (target === null) return false;
      enterFieldAt(editor, target, dir === "forward" ? "start" : "end");
      return true;
    };
    /** Enter with the lock on: a new formula line under this one. */
    const newLine = (): void => {
      const at = pos();
      if (at === undefined) return;
      const { state, view } = editor;
      const after = kind === "display" ? at + current.nodeSize : state.doc.resolve(at).after();
      view.dispatch(state.tr.insert(after, state.schema.nodes.displayMath.create({ latex: "" })).scrollIntoView());
      enterFieldAt(editor, after, "start");
    };
    /** Backspace at the start with the lock on: back to the formula line above (an empty line is removed). */
    const backToAbove = (): boolean => {
      const at = pos();
      if (at === undefined) return false;
      const above = neighborFormula(editor.view, at, current, kind, "backward");
      if (above === null) return false;
      if (mf.value.trim() === "") {
        const { state, view } = editor;
        // A display line is removed whole; an inline formula just leaves its (now empty) paragraph.
        view.dispatch(state.tr.delete(at, at + current.nodeSize));
      }
      enterFieldAt(editor, above, "end");
      return true;
    };

    // Swap this formula's paragraph for a display formula, and move into it.
    const toDisplay = (): boolean => {
      const at = pos();
      if (at === undefined) return false;
      const { state, view } = editor;
      const $at = state.doc.resolve(at);
      const type = state.schema.nodes.displayMath;
      if (!type || $at.parent.type.name !== "paragraph" || $at.parent.childCount !== 1) return false;
      const start = $at.before();
      view.dispatch(state.tr.replaceWith(start, $at.after(), type.create({ latex: "" })));
      enterFieldAt(editor, start, "start");
      return true;
    };

    // Keep the document's `latex` attribute in step with what's typed.
    const save = () => {
      const at = pos();
      if (at === undefined || mf.value === current.attrs.latex) return;
      editor.view.dispatch(editor.state.tr.setNodeMarkup(at, undefined, { ...current.attrs, latex: mf.value }));
    };
    const slots = new MathSlots(mf);
    const autocomplete = new MathAutocomplete(mf, suggestionList(), save, slots);
    // Sent by MathLive right before each change, so slots can follow edits.
    mf.addEventListener("beforeinput", () => slots.beforeEdit());
    mf.addEventListener("input", (e) => {
      autocomplete.onInput(e as InputEvent);
      slots.restyle();
      save();
    });

    // → past the end or ← before the start leaves in that direction. ↓ and ↑
    // fire when there's no lower or upper part left to move to (a fraction's
    // denominator, an integral's lower bound, or a plain formula): they're
    // the quick hop over a formula, ↓ to its end and ↑ to its start (D-016).
    mf.addEventListener("move-out", (e) => {
      const dir = e.detail.direction;
      e.preventDefault();
      const way = dir === "forward" || dir === "downward" ? "forward" : "backward";
      // With the lock on, a formula line right below or above is where you go (D-030).
      if (locked() && toNeighbor(way)) return;
      field.leave(way);
    });

    // True while an exponent opened by the digit shortcut is waiting for its digits.
    let autoExponent = false;
    mf.addEventListener("pointerdown", () => (autoExponent = false));
    mf.addEventListener("blur", () => (autoExponent = false));

    // Capture phase: runs before MathLive's own key handling.
    mf.addEventListener(
      "keydown",
      (e) => {
        // First, act on any letters typed a moment ago that MathLive hasn't
        // reported yet (a fast `int` + Tab must insert ∫ before Tab runs).
        autocomplete.flush();
        // Before MathLive changes anything, so slots can follow the edit.
        slots.beforeKey();
        // The suggestion list gets first pick (Tab, Enter, ↑↓, Esc while open).
        if (autocomplete.onKeyDown(e)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        // `$` typed again in a just-opened, empty inline formula that's alone in
        // its paragraph makes it a display formula: `$$` (MATH_INPUT.md).
        if (kind === "inline" && e.key === "$" && !e.metaKey && !e.ctrlKey && !e.altKey && mf.value === "" && toDisplay()) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        // A backslash would drop into MathLive's raw-LaTeX mode, where commands
        // are pasted in as text. horse has no LaTeX typing (PRODUCT.md), so ignore it.
        if (e.key === "\\" && !e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        // MathLive's default Esc switches to raw-LaTeX typing; horse's Esc leaves.
        // Enter leaves too (the suggestion list already took its Enter above, so
        // this one only runs when no list is open). Shift/⌘-Enter are left alone.
        const isEsc =
          e.key === "Escape" || (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey);
        const isCmdM = e.metaKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "m";
        if (isEsc || isCmdM) {
          e.preventDefault();
          e.stopPropagation();
          if (locked() && e.key === "Enter") {
            // With the lock on, Enter starts the next formula line (D-030).
            // On an empty line it does nothing, so blank formulas don't pile up.
            if (mf.value.trim() !== "") newLine();
            return;
          }
          // ⌘M always gets you out, so it also turns the lock off.
          if (isCmdM) modes.setLocked(false);
          field.leave("forward");
          return;
        }
        // Space / Shift-Space (or Tab / Shift-Tab) move between slots
        // (MATH_INPUT.md "Structures and slots", D-010). Outside any slot,
        // Space falls through and still separates words ("r theta").
        const isNext = e.key === " " || e.key === "Tab";
        if (isNext && !e.metaKey && !e.ctrlKey && !e.altKey && slots.tab(e.shiftKey ? -1 : 1)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        // An exponent opened by a digit after a variable (x2) takes only
        // digits and closes on the next key: x2+1 is x²+1 (D-013).
        if (autoExponent) {
          const step = afterAutoExponent(e);
          if (step === "exit" || step === "exit-consume") {
            mf.executeCommand("moveAfterParent");
            slots.beforeKey(); // the caret moved; the key's edit starts from here
          }
          if (step !== "stay" && step !== "ignore") autoExponent = false;
          if (step === "exit-consume") {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
        }
        // A digit right after a variable is its exponent (x2 -> x²). The
        // command opens the exponent; the key itself then types into it.
        if (isDigitKey(e.key) && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && startsExponent(mf)) {
          mf.executeCommand("moveToSuperscript");
          autoExponent = true;
        }
        // Backspace with nothing left to delete before the cursor (the very
        // start of the formula, or a formula you just opened) backs out of
        // Math Mode. An empty formula is removed; otherwise the cursor lands
        // just before the formula (D-012).
        if (
          e.key === "Backspace" &&
          !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey &&
          mf.position === 0 &&
          mf.selection.ranges.every(([a, b]) => a === b)
        ) {
          e.preventDefault();
          e.stopPropagation();
          if (locked() && backToAbove()) return;
          field.leave("backward");
          return;
        }
        // Space at the very end of the formula (not in any slot) is "done":
        // back to Text Mode with the cursor right after it, no space typed (D-011).
        // With the lock on it stays in the formula, like Space in the middle (D-030).
        if (e.key === " " && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && mf.position === mf.lastOffset && !locked()) {
          e.preventDefault();
          e.stopPropagation();
          field.leave("forward");
        }
      },
      { capture: true },
    );

    mf.addEventListener("focus", () => {
      // Being edited isn't "selected as a whole" (the solid blue look): that
      // would otherwise stay on after a `$$` conversion or Enter-to-edit.
      dom.classList.remove("is-selected");
      modes.enter(field);
    });
    mf.addEventListener("blur", () => {
      autocomplete.close();
      // Positions can change while we're away (undo in the document), so
      // start fresh next time.
      slots.reset();
      modes.exit(field);
    });

    return {
      dom,
      update(next) {
        if (next.type !== current.type) return false;
        current = next;
        // Undo/redo changes the attribute; show it in the field.
        if (mf.value !== next.attrs.latex) {
          mf.setValue(next.attrs.latex as string, { silenceNotifications: true });
          slots.reset();
          autocomplete.markSeen();
        }
        return true;
      },
      selectNode() {
        dom.classList.add("is-selected");
      },
      deselectNode() {
        dom.classList.remove("is-selected");
      },
      // Events inside the field belong to MathLive, not ProseMirror.
      stopEvent: (event) => event.target === mf || mf.contains(event.target as globalThis.Node),
      // MathLive manages its own DOM.
      ignoreMutation: () => true,
      destroy() {
        autocomplete.close();
        modes.exit(field);
      },
    };
  };
}
