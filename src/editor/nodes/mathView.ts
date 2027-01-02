// The math field inside a math node, shared by inline and display math.
//
// What the keys do inside the field is src/math/mathInput.ts; this file is
// about the formula's place in the note.
//
// Both kinds are *atoms* in the document: ProseMirror treats the whole formula
// as one unit and never looks inside. On screen it's a MathLive <math-field>,
// which owns every key while it has focus. That split keeps the two editors
// from fighting over the same keystrokes. The two kinds differ only in where
// the caret goes when you leave (leaveInline / leaveDisplay below).
//
// Behavior follows docs/MATH_INPUT.md, "Entering and leaving Math Mode".
import { fitFormula } from "./fitFormula";
import type { Editor, NodeViewRenderer } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { TextSelection, type Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { attachMathInput } from "../../math/mathInput";
import { createMathField, focusMathField, type MathfieldElement } from "../../math/mathlive";
import type { ActiveMathField, LeaveDirection, ModeStore } from "../mathMode";
import { numberButton } from "./numberButton";
import { mod, onlyMod } from "../../platform";

export type MathKind = "inline" | "display";

/** The <math-field> inside the inline math node at `pos`, if it's rendered. */
export function mathFieldAt(view: EditorView, pos: number): MathfieldElement | null {
  const dom = view.nodeDOM(pos);
  return dom instanceof HTMLElement ? dom.querySelector("math-field") : null;
}

/**
 * Keys typed while a formula is still opening. Making the node and focusing
 * its field takes up to a tenth of a second, and a fast typist's next letter would
 * land in the paragraph instead (`$W=` came out as `=` in the formula and a
 * stray W after it). They're held here and typed into the field once it's
 * ready. Only one formula opens at a time, so there's only one.
 */
interface Hold {
  keys: string[];
  release(): string[];
}
let held: Hold | null = null;

function holdKeys(editor: Editor): Hold {
  // Another formula was still opening: its keys come along.
  const waiting = held?.release() ?? [];
  const page = editor.view.dom;
  const onKey = (e: KeyboardEvent) => {
    if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    // Swapping one formula for another (`$$`) leaves the keyboard with nobody
    // for a moment, so the keys go to the body.
    const lost = e.target === document.body;
    if (!lost && !(e.target instanceof globalThis.Node && page.contains(e.target))) return;
    if (e.key === "Backspace" && hold.keys.length > 0) hold.keys.pop();
    else if (e.key.length === 1 || (e.key === "Enter" && !e.shiftKey)) hold.keys.push(e.key);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const hold: Hold = {
    keys: waiting,
    release() {
      document.removeEventListener("keydown", onKey, true);
      if (held === hold) held = null;
      return hold.keys;
    },
  };
  document.addEventListener("keydown", onKey, true);
  held = hold;
  return hold;
}

/** The formula being opened now, if any. (A function, so TypeScript doesn't assume it hasn't changed.) */
const opening = (): Hold | null => held;

/** Type held keys on the page, as the keyboard would. */
function typeOnPage(editor: Editor, keys: string[]): void {
  const { view } = editor;
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!;
    if (key === "Enter") editor.commands.keyboardShortcut("Enter");
    else {
      const { from, to } = view.state.selection;
      const insert = () => view.state.tr.insertText(key, from, to);
      if (!view.someProp("handleTextInput", (f) => f(view, from, to, key, insert))) view.dispatch(insert());
    }
    // A `$` started a formula: the rest belongs to it.
    const next = opening();
    if (next) return void next.keys.push(...keys.slice(i + 1));
  }
}

/** Type held keys into a field the way the keyboard would: the special keys first, then as text. */
function replay(editor: Editor, mf: MathfieldElement, keys: string[]): void {
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]!;
    const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    if (mf.dispatchEvent(e) && key.length === 1) mf.executeCommand(["typedText", key]);
    // The second `$` of `$$` swaps this formula for a display one, and Enter
    // can start the next line: that one is now opening, and gets the rest.
    const next = opening();
    if (next) return void next.keys.push(...keys.slice(i + 1));
    // That key left the formula: carry on after it.
    if (document.activeElement !== mf) return typeOnPage(editor, keys.slice(i + 1));
  }
}

/**
 * Move the keyboard into the field at `pos`. Waits for the node view to
 * mount, then keeps trying for a few frames: right after a native menu click
 * the window isn't active yet, and a single focus() is silently dropped
 * (Math ▸ Math Mode inserted a field but never entered it).
 */
export function enterFieldAt(editor: Editor, pos: number, where: "start" | "end", typed = ""): void {
  const hold = holdKeys(editor);
  let tries = 0;
  const attempt = () => {
    // Another formula started opening after this one, and took the keys.
    if (held !== hold) return;
    if (editor.isDestroyed) return void hold.release();
    const mf = mathFieldAt(editor.view, pos);
    if (mf) {
      if (!mf.hasFocus()) focusMathField(mf, where);
      // Ask the browser, not the field: MathLive says "focused" some 60 ms
      // before keys really go there.
      if (document.activeElement === mf) {
        const next = hold.release();
        // The key that started this formula (math lock, D-030), typed as if
        // into the field, so autocomplete and the special keys see it.
        if (typed) mf.executeCommand(["typedText", typed]);
        replay(editor, mf, next);
        return;
      }
    }
    if (++tries < 60) return void requestAnimationFrame(attempt);
    // It never got the keyboard: what was typed goes on the page, not away.
    const keys = hold.release();
    editor.view.focus();
    typeOnPage(editor, keys);
  };
  setTimeout(attempt);
}

/**
 * Turn the paragraph at `start` into a display formula; returns where the
 * formula is. The first line of a list item has to stay a paragraph, so there
 * the formula goes right under it.
 */
export function paragraphToDisplay(tr: Transaction, start: number, latex = ""): number {
  const $start = tr.doc.resolve(start);
  const line = $start.nodeAfter!;
  const formula = tr.doc.type.schema.nodes.displayMath!.create({ latex });
  const index = $start.index();
  if ($start.parent.canReplaceWith(index, index + 1, formula.type)) {
    tr.replaceWith(start, start + line.nodeSize, formula);
    return start;
  }
  if (line.content.size > 0) tr.delete(start + 1, start + 1 + line.content.size);
  tr.insert(start + 2, formula);
  return start + 2;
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
    const $at = tr.doc.resolve(at);
    const above = $at.nodeBefore;
    if ($at.depth > 0 && above?.isTextblock && above.childCount === 0) {
      // `$$` in a list item left its empty line above (paragraphToDisplay): back to that.
      tr.delete(at, at + node.nodeSize);
      tr.setSelection(TextSelection.create(tr.doc, at - 1));
      view.dispatch(tr.scrollIntoView());
      return;
    }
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
  return ({ node, getPos, editor, decorations }) => {
    let current: PMNode = node;
    const pos = (): number | undefined => (typeof getPos === "function" ? getPos() : undefined);

    const dom = document.createElement(kind === "inline" ? "span" : "div");
    dom.className = kind === "inline" ? "math-inline" : "math-display";
    dom.contentEditable = "false";
    const mf = createMathField(current.attrs.latex as string);
    dom.append(mf);
    // A display formula has its equation number beside it.
    const number = kind === "display" ? numberButton(editor, pos) : null;
    if (number) {
      number.show(decorations);
      dom.append(number.dom);
    }

    const field: ActiveMathField = {
      kind,
      mf,
      pos,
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
        input.autocomplete.insertAtCaret(trigger);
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
    /** A new formula line under this one: empty (Enter with the lock on) or starting from `latex` (⌘↵). */
    const newLine = (latex = ""): void => {
      const at = pos();
      if (at === undefined) return;
      const { state, view } = editor;
      const after = kind === "display" ? at + current.nodeSize : state.doc.resolve(at).after();
      view.dispatch(state.tr.insert(after, state.schema.nodes.displayMath.create({ latex })).scrollIntoView());
      enterFieldAt(editor, after, latex ? "end" : "start");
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
      if ($at.parent.type.name !== "paragraph" || $at.parent.childCount !== 1) return false;
      const { tr } = state;
      const formula = paragraphToDisplay(tr, $at.before());
      view.dispatch(tr);
      enterFieldAt(editor, formula, "start");
      return true;
    };

    // Keep the document's `latex` attribute in step with what's typed.
    const save = () => {
      const at = pos();
      if (at === undefined || mf.value === current.attrs.latex) return;
      editor.view.dispatch(editor.state.tr.setNodeMarkup(at, undefined, { ...current.attrs, latex: mf.value }));
    };
    const input = attachMathInput(mf, {
      changed: save,
      caretMoved: () => modes.caretMoved(field),
      leave: (way) => field.leave(way),
      moveOut(way) {
        // With the lock on, a formula line right below or above is where you go (D-030).
        if (locked() && toNeighbor(way)) return;
        field.leave(way);
      },
      enter() {
        // With the lock on, Enter starts the next formula line (D-030).
        // On an empty line it does nothing, so blank formulas don't pile up.
        if (!locked()) return field.leave("forward");
        if (mf.value.trim() !== "") newLine();
      },
      toggleMode() {
        // ⌘M always gets you out, so it also turns the lock off.
        modes.setLocked(false);
        field.leave("forward");
      },
      backspaceAtStart() {
        // An empty formula is removed; otherwise the cursor lands just before the formula (D-012).
        if (locked() && backToAbove()) return;
        field.leave("backward");
      },
      spaceAtEnd() {
        // Back to Text Mode with the cursor right after the formula, no space typed (D-011).
        // With the lock on it stays in the formula, like Space in the middle (D-030).
        if (locked()) return false;
        field.leave("forward");
        return true;
      },
      key(e) {
        // `$` typed again in a just-opened, empty inline formula that's alone in
        // its paragraph makes it a display formula: `$$` (MATH_INPUT.md).
        const bare = !e.metaKey && !e.ctrlKey && !e.altKey;
        if (kind === "inline" && e.key === "$" && bare && mf.value === "") return toDisplay();
        // ⌘⇧N numbers this equation (ProseMirror's keymap never sees keys typed here).
        if (e.key.toLowerCase() === "n" && onlyMod(e) && e.shiftKey) {
          editor.commands.toggleEquationNumber();
          return true;
        }
        // ⌘↵: the next line of a derivation, starting from a copy of this one (D-031).
        if (e.key === "Enter" && mod(e) && !e.shiftKey && !e.altKey) {
          if (mf.value.trim() !== "") newLine(mf.value);
          return true;
        }
        return false;
      },
    });

    mf.addEventListener("focus", () => {
      // Being edited isn't "selected as a whole" (the solid blue look): that
      // would otherwise stay on after a `$$` conversion or Enter-to-edit.
      dom.classList.remove("is-selected");
      modes.enter(field);
    });
    mf.addEventListener("blur", () => modes.exit(field));
    // The same sizes as Note.css: display formulas are a little larger than text.
    const stopFitting = fitFormula(mf, dom, kind === "display" ? 1.15 : 1);

    return {
      dom,
      update(next, decos) {
        if (next.type !== current.type) return false;
        const edited = next.attrs.latex !== current.attrs.latex;
        current = next;
        number?.show(decos);
        // Undo/redo changes the formula; show it in the field. If something else
        // about the node changed (its number), leave the field alone: it may
        // hold a letter typed a moment ago that isn't saved yet.
        if (edited && mf.value !== next.attrs.latex) {
          mf.setValue(next.attrs.latex as string, { silenceNotifications: true });
          input.replaced();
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
      stopEvent: (event) =>
        event.target === mf || mf.contains(event.target as globalThis.Node) || event.target === number?.dom,
      // MathLive manages its own DOM.
      ignoreMutation: () => true,
      destroy() {
        stopFitting();
        input.destroy();
        modes.exit(field);
      },
    };
  };
}
