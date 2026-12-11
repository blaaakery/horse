// Inline math: a formula inside a sentence (ARCHITECTURE.md "Document model").
//
// In the document it's an *atom*: ProseMirror treats the whole formula as one
// character and never looks inside. On screen it's a MathLive <math-field>,
// which owns every key while it has focus. That split keeps the two editors
// from fighting over the same keystrokes.
//
// Behavior follows docs/MATH_INPUT.md, "Entering and leaving Math Mode".
import { afterAutoExponent, isDigitKey, isVariableAtom } from "../../math/exponent";
import { Node, mergeAttributes, type Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { MathAutocomplete } from "../../math/mathAutocomplete";
import { MathSlots } from "../../math/mathSlots";
import { createMathField, focusMathField, type MathfieldElement } from "../../math/mathlive";
import { suggestionList } from "../../ui/SuggestionList";
import { ModeStore, type ActiveMathField, type LeaveDirection } from "../mathMode";

export interface InlineMathStorage {
  modes: ModeStore;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    inlineMath: {
      /** Insert an empty inline math field at the cursor and enter Math Mode. */
      insertInlineMath: () => ReturnType;
      /** ⌘M: enter Math Mode from text, or leave the current field. */
      toggleMathMode: () => ReturnType;
    };
  }
  interface Storage {
    inlineMath: InlineMathStorage;
  }
}

/** The <math-field> inside the inline math node at `pos`, if it's rendered. */
function mathFieldAt(view: EditorView, pos: number): MathfieldElement | null {
  const dom = view.nodeDOM(pos);
  return dom instanceof HTMLElement ? dom.querySelector("math-field") : null;
}

/**
 * Move the keyboard into the field at `pos`. Waits for the node view to
 * mount, then keeps trying for a few frames: right after a native menu click
 * the window isn't active yet, and a single focus() is silently dropped
 * (Math ▸ Math Mode inserted a field but never entered it).
 */
function enterFieldAt(editor: Editor, pos: number, where: "start" | "end"): void {
  let tries = 0;
  const attempt = () => {
    if (editor.isDestroyed) return;
    const mf = mathFieldAt(editor.view, pos);
    if (mf) {
      if (mf.hasFocus()) return;
      focusMathField(mf, where);
      if (mf.hasFocus()) return;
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
 * ⌘M can arrive twice for one press, from the native menu's shortcut and
 * from the editor's own key binding. Two toggles cancel out (in, then
 * straight back out), so a repeat this soon is ignored.
 */
const TOGGLE_REPEAT_MS = 250;
let lastToggle = 0;

export const InlineMath = Node.create<Record<string, never>, InlineMathStorage>({
  name: "inlineMath",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,
  // Its keys (Backspace, arrows, `$`) must run before TipTap's defaults.
  priority: 1000,

  addStorage() {
    return { modes: new ModeStore() };
  },

  addAttributes() {
    return {
      latex: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-latex") ?? "",
        renderHTML: (attrs) => ({ "data-latex": attrs.latex }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="inline-math"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-type": "inline-math" })];
  },

  addCommands() {
    return {
      insertInlineMath:
        () =>
        ({ tr, dispatch, editor }) => {
          if (dispatch) {
            const pos = tr.selection.from;
            tr.replaceSelectionWith(this.type.create({ latex: "" }), false);
            enterFieldAt(editor, pos, "start");
          }
          return true;
        },

      toggleMathMode:
        () =>
        ({ commands }) => {
          const now = Date.now();
          if (now - lastToggle < TOGGLE_REPEAT_MS) return true;
          lastToggle = now;
          const active = this.storage.modes.active;
          if (active) {
            active.leave("forward");
            return true;
          }
          return commands.insertInlineMath();
        },
    };
  },

  addKeyboardShortcuts() {
    // These only run in Text Mode: while a math field has focus, it gets the
    // keys and ProseMirror never sees them (see stopEvent below).
    // (`$` is handled in addProseMirrorPlugins, as typed text, not as a key.)
    return {
      // Backspace into a field from the right selects it; a second Backspace
      // deletes it (TipTap's default handles a selected node).
      Backspace: ({ editor }) => {
        const { selection } = editor.state;
        const before = selection.$from.nodeBefore;
        if (!selection.empty || before?.type.name !== this.name) return false;
        const pos = selection.from - before.nodeSize;
        editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
        return true;
      },
      Delete: ({ editor }) => {
        const { selection } = editor.state;
        const after = selection.$from.nodeAfter;
        if (!selection.empty || after?.type.name !== this.name) return false;
        editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, selection.from)));
        return true;
      },

      // Arrow keys move *into* a field, mirroring how they move out of one,
      // so you can reach any formula without the mouse.
      ArrowRight: ({ editor }) => {
        const { selection } = editor.state;
        if (!selection.empty || selection.$from.nodeAfter?.type.name !== this.name) return false;
        enterFieldAt(editor, selection.from, "start");
        return true;
      },
      ArrowLeft: ({ editor }) => {
        const { selection } = editor.state;
        const before = selection.$from.nodeBefore;
        if (!selection.empty || before?.type.name !== this.name) return false;
        enterFieldAt(editor, selection.from - before.nodeSize, "end");
        return true;
      },
      // Enter on a selected formula edits it.
      Enter: ({ editor }) => {
        const { selection } = editor.state;
        if (!(selection instanceof NodeSelection) || selection.node.type.name !== this.name) return false;
        enterFieldAt(editor, selection.from, "end");
        return true;
      },
    };
  },

  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        key: new PluginKey("inlineMathDollar"),
        props: {
          // `$` is caught as *typed text*, not as a key binding: text can
          // arrive without a matching keydown (other keyboard layouts, input
          // methods, accessibility tools), and this hook sees all of it.
          handleTextInput(view, from, to, text) {
            if (text !== "$") return false;
            // `\$` types a literal dollar sign: swap the backslash for "$".
            if (from === to && view.state.doc.textBetween(Math.max(0, from - 1), from) === "\\") {
              view.dispatch(view.state.tr.insertText("$", from - 1, to));
              return true;
            }
            return editor.commands.insertInlineMath();
          },
        },
      }),
    ];
  },

  addNodeView() {
    const modes = this.storage.modes;

    return ({ node, getPos, editor }) => {
      let current: PMNode = node;
      const pos = (): number | undefined => (typeof getPos === "function" ? getPos() : undefined);

      const dom = document.createElement("span");
      dom.className = "math-inline";
      dom.contentEditable = "false";
      const mf = createMathField(current.attrs.latex as string);
      dom.append(mf);

      const field: ActiveMathField = {
        leave(direction: LeaveDirection) {
          const at = pos();
          if (at === undefined) return;
          const { state, view } = editor;
          const tr = state.tr;
          if (mf.value.trim() === "") {
            // An empty field left behind is just clutter (e.g. a stray `$`).
            tr.delete(at, at + current.nodeSize);
            tr.setSelection(TextSelection.create(tr.doc, at));
          } else {
            const target = direction === "forward" ? at + current.nodeSize : at;
            tr.setSelection(TextSelection.create(tr.doc, target));
          }
          view.dispatch(tr.scrollIntoView());
          view.focus();
        },
        command(name) {
          mf.executeCommand(name);
        },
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
        field.leave(dir === "forward" || dir === "downward" ? "forward" : "backward");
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
          // A backslash would drop into MathLive's raw-LaTeX mode, where commands
          // are pasted in as text. noted has no LaTeX typing (PRODUCT.md), so ignore it.
          if (e.key === "\\" && !e.metaKey && !e.ctrlKey && !e.altKey) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          // MathLive's default Esc switches to raw-LaTeX typing; noted's Esc leaves.
          const isEsc = e.key === "Escape";
          const isCmdM = e.metaKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "m";
          if (isEsc || isCmdM) {
            e.preventDefault();
            e.stopPropagation();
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
            field.leave("backward");
            return;
          }
          // Space at the very end of the formula (not in any slot) is "done":
          // back to Text Mode with the cursor right after it, no space typed (D-011).
          if (e.key === " " && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && mf.position === mf.lastOffset) {
            e.preventDefault();
            e.stopPropagation();
            field.leave("forward");
          }
        },
        { capture: true },
      );

      mf.addEventListener("focus", () => modes.enter(field));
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
  },
});
