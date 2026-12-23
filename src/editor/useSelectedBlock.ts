// Is a graph selected? Its settings are in the Properties deck, so the window
// shows that deck while one is (App.tsx). A diagram's tools are on the diagram.
import { NodeSelection } from "@tiptap/pm/state";
import { useEditorState, type Editor } from "@tiptap/react";

const WITH_SETTINGS = ["graphBlock"];

export function useSelectedBlock(editor: Editor | null): boolean {
  return (
    useEditorState({
      editor,
      selector: ({ editor: e }) => {
        const s = e?.state.selection;
        return s instanceof NodeSelection && WITH_SETTINGS.includes(s.node.type.name);
      },
    }) ?? false
  );
}
