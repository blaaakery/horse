// Taking things from the scratch pane to the page. The page keeps its caret
// where it was, and nothing selected there is replaced.
import type { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import type { GraphAttrs } from "../graph/graphModel";

/** The position after the top-level block the caret (or selected block) is in. */
function afterBlock(editor: Editor): number {
  const { $to, to } = editor.state.selection;
  return $to.depth > 0 ? $to.after(1) : to;
}

/** A formula at the page's caret; after a selected block, on a line of its own. */
export function putFormula(editor: Editor, latex: string): void {
  const { selection } = editor.state;
  if (selection instanceof NodeSelection && selection.node.isBlock) {
    editor.commands.insertContentAt(selection.to, { type: "displayMath", attrs: { latex } });
    return;
  }
  const at = selection.to;
  editor
    .chain()
    .insertContentAt(at, { type: "inlineMath", attrs: { latex } })
    .command(({ tr }) => {
      // Carry on after the new formula.
      const end = tr.mapping.map(at, 1);
      if (tr.doc.resolve(end).parent.inlineContent) tr.setSelection(TextSelection.create(tr.doc, end));
      return true;
    })
    .run();
}

/** A graph block on its own line after the caret's block. */
export function putGraph(editor: Editor, graph: GraphAttrs): void {
  editor.commands.insertContentAt(afterBlock(editor), { type: "graphBlock", attrs: graph });
}
