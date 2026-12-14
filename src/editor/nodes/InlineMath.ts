// Inline math: a formula inside a sentence (ARCHITECTURE.md "Document model").
//
// In the document it's an *atom*: one character as far as ProseMirror knows.
// The field itself (a MathLive <math-field>) lives in mathView.ts, shared with
// display math. This file is the node's schema, its commands and its keys in
// Text Mode.
//
// Behavior follows docs/MATH_INPUT.md, "Entering and leaving Math Mode".
import { Node, mergeAttributes } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { ModeStore } from "../mathMode";
import { createMathNodeView, enterFieldAt } from "./mathView";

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
      mathId: {
        // Set when a graph links to this formula (src/graph/graphModel.ts), so the graph can find it again.
        default: null,
        parseHTML: (el) => el.getAttribute("data-math-id"),
        renderHTML: (attrs) => (attrs.mathId ? { "data-math-id": attrs.mathId } : {}),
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
            // After this command finishes: leaving dispatches its own
            // transaction, and doing that inside a command makes ProseMirror
            // reject the command's own one ("mismatched transaction").
            setTimeout(() => active.leave("forward"));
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
    return createMathNodeView("inline", this.storage.modes);
  },
});
