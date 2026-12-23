// A graph or diagram selected as a whole isn't replaced by the next letter you
// type, the way selected text is: one stray key would throw away a drawing.
// Backspace, Delete and Cut still remove it.
//
// And after ⌘A, ← and → always drop the selection (the browser didn't, in a
// note that starts with a formula, so the next letter replaced everything).
import { Extension, type Editor } from "@tiptap/core";
import { AllSelection, NodeSelection, Plugin, Selection } from "@tiptap/pm/state";
import { enterFieldAt } from "./nodes/mathView";

const KEPT = ["graphBlock", "diagramBlock"];

function leaveAll(editor: Editor, side: "start" | "end"): boolean {
  const { doc, selection, tr } = editor.state;
  if (!(selection instanceof AllSelection)) return false;
  const to = side === "start" ? Selection.atStart(doc) : Selection.atEnd(doc);
  editor.view.dispatch(tr.setSelection(to).scrollIntoView());
  if (to instanceof NodeSelection && to.node.type.name === "displayMath") enterFieldAt(editor, to.from, side);
  return true;
}

export const KeepBlocks = Extension.create({
  name: "keepBlocks",
  addKeyboardShortcuts() {
    return {
      ArrowLeft: ({ editor }) => leaveAll(editor, "start"),
      ArrowRight: ({ editor }) => leaveAll(editor, "end"),
    };
  },
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        handleTextInput: ({ state: { selection } }) =>
          selection instanceof NodeSelection && KEPT.includes(selection.node.type.name),
      },
    }),
  ],
});
