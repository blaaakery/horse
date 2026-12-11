// Paragraph indent, like Writer's Increase/Decrease Indent buttons.
// Inside a list, the same commands nest or un-nest the list item instead.
import { Extension } from "@tiptap/core";
import type { EditorState, Transaction } from "@tiptap/pm/state";

export const MAX_INDENT = 8;
/** Each indent level is half an inch, like Writer's default tab stops. */
export const INDENT_STEP_IN = 0.5;
const BLOCKS = ["paragraph", "heading"];

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    indent: {
      indent: () => ReturnType;
      outdent: () => ReturnType;
    };
  }
}

export function clampIndent(level: number): number {
  return Math.min(MAX_INDENT, Math.max(0, Math.round(level)));
}

/** Reads a level back from a `margin-left` like "1in" (pasted or reopened HTML). */
export function indentFromMargin(margin: string): number {
  const match = /^([\d.]+)in$/.exec(margin.trim());
  return match ? clampIndent(Number(match[1]) / INDENT_STEP_IN) : 0;
}

function shiftIndent(state: EditorState, tr: Transaction, delta: number, apply: boolean): boolean {
  const { from, to } = state.selection;
  let changed = false;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!BLOCKS.includes(node.type.name)) return true; // keep looking inside
    const current = Number(node.attrs.indent) || 0;
    const next = clampIndent(current + delta);
    if (next !== current) {
      changed = true;
      if (apply) tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next });
    }
    return false;
  });
  return changed;
}

export const Indent = Extension.create({
  name: "indent",

  addGlobalAttributes() {
    return [
      {
        types: BLOCKS,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el) => indentFromMargin(el.style.marginLeft),
            renderHTML: (attrs) =>
              attrs.indent ? { style: `margin-left: ${attrs.indent * INDENT_STEP_IN}in` } : {},
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      indent:
        () =>
        ({ editor, commands, state, tr, dispatch }) =>
          editor.isActive("listItem")
            ? commands.sinkListItem("listItem")
            : shiftIndent(state, tr, +1, Boolean(dispatch)),
      outdent:
        () =>
        ({ editor, commands, state, tr, dispatch }) =>
          editor.isActive("listItem")
            ? commands.liftListItem("listItem")
            : shiftIndent(state, tr, -1, Boolean(dispatch)),
    };
  },
});
