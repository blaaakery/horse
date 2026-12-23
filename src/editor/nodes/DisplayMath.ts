// Display math: a formula on its own centered line (ARCHITECTURE.md "Document
// model"). A block atom with `latex` and `numbered`: a numbered one shows "(2)"
// at the right margin (the number is counted, never stored; equationPlugin.ts).
//
// It shares the field itself with inline math (mathView.ts) and the same
// ModeStore, so the status bar and the toolbar button work the same way.
// Made by typing `$$` at the start of an empty paragraph (see mathView.ts).
import { Node, mergeAttributes } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { pasteMathPlugin } from "../pasteMath";
import { isKeyRepeat, toggleNumber } from "../toggleNumber";
import { createMathNodeView, enterFieldAt, paragraphToDisplay } from "./mathView";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    displayMath: {
      /** Insert ▸ Display Formula: an empty display formula on its own line, with the caret in it. */
      insertDisplayMath: () => ReturnType;
      /** Math ▸ Number This Equation: number the display formula you're in or have selected, or stop numbering it. */
      toggleEquationNumber: () => ReturnType;
    };
  }
}

export const DisplayMath = Node.create({
  name: "displayMath",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  priority: 1000,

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
      numbered: {
        default: false,
        parseHTML: (el) => el.getAttribute("data-numbered") === "true",
        renderHTML: (attrs) => (attrs.numbered ? { "data-numbered": "true" } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="display-math"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "display-math" })];
  },

  addCommands() {
    return {
      toggleEquationNumber:
        () =>
        ({ state, tr, dispatch, editor }) => {
          const { selection } = state;
          const field = editor.storage.inlineMath.modes.active;
          // The formula you're typing in, else the one selected as a whole.
          const at = field ? (field.pos() ?? -1) : selection instanceof NodeSelection ? selection.from : -1;
          if (at < 0 || state.doc.nodeAt(at)?.type !== this.type) return false;
          if (dispatch && !isKeyRepeat()) toggleNumber(tr, at);
          return true;
        },
      insertDisplayMath:
        () =>
        ({ state, tr, dispatch, editor }) => {
          const { $from } = state.selection;
          if ($from.depth < 1) return false;
          if (dispatch) {
            let at: number;
            if ($from.parent.isTextblock && $from.parent.content.size === 0) {
              // An empty line becomes the formula.
              at = paragraphToDisplay(tr, $from.before());
            } else {
              // Otherwise it goes on a new line after this one.
              at = $from.after();
              tr.insert(at, this.type.create());
            }
            dispatch(tr);
            enterFieldAt(editor, at, "start");
          }
          return true;
        },
    };
  },

  // The plain-text clipboard gets the formula as LaTeX.
  renderText({ node }) {
    return `$$${String(node.attrs.latex ?? "")}$$`;
  },

  addProseMirrorPlugins() {
    return [pasteMathPlugin()];
  },

  addKeyboardShortcuts() {
    // Text Mode only: while a field has focus, it gets the keys itself.
    // Arrows walk into a formula from the line above or below, the way they
    // walk into an inline one from beside it.
    const enterNeighbour =
      (dir: "up" | "down") =>
      ({ editor }: { editor: import("@tiptap/core").Editor }): boolean => {
        const { selection } = editor.state;
        // Already selected as a whole (e.g. after Backspace): arrows edit it.
        if (selection instanceof NodeSelection && selection.node.type.name === this.name) {
          enterFieldAt(editor, selection.from, dir === "down" ? "start" : "end");
          return true;
        }
        if (!selection.empty || !editor.view.endOfTextblock(dir)) return false;
        const $from = selection.$from;
        const next = dir === "down" ? $from.after() : $from.before();
        const node = dir === "down" ? editor.state.doc.resolve(next).nodeAfter : editor.state.doc.resolve(next).nodeBefore;
        if (node?.type.name !== this.name) return false;
        enterFieldAt(editor, dir === "down" ? next : next - node.nodeSize, dir === "down" ? "start" : "end");
        return true;
      };

    return {
      ArrowDown: enterNeighbour("down"),
      ArrowUp: enterNeighbour("up"),
      ArrowRight: enterNeighbour("down"),
      ArrowLeft: enterNeighbour("up"),
      // Enter on a selected formula edits it.
      Enter: ({ editor }) => {
        const { selection } = editor.state;
        if (!(selection instanceof NodeSelection) || selection.node.type.name !== this.name) return false;
        enterFieldAt(editor, selection.from, "end");
        return true;
      },
    };
  },

  addNodeView() {
    // The mode store is shared with inline math: one Math Mode for the app.
    return createMathNodeView("display", this.editor.storage.inlineMath.modes);
  },
});
