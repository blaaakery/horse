import { useEditorState, type Editor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import { EMPTY_OUTLINE, outlineOf, sameOutline, type Outline } from "./outline";

export interface LiveOutline {
  outline: Outline;
  /** Where the caret is, so the Navigator can show which heading you're under. */
  caret: number;
  /** Position of the equation that's selected as a whole, or -1. */
  selectedEquation: number;
}

const NONE: LiveOutline = { outline: EMPTY_OUTLINE, caret: 0, selectedEquation: -1 };

/** The note's headings and equations, kept current as you type. */
export function useOutline(editor: Editor | null): LiveOutline {
  const live = useEditorState({
    editor,
    selector: ({ editor: e }): LiveOutline => {
      if (!e) return NONE;
      const { doc, selection } = e.state;
      return {
        outline: outlineOf(doc),
        caret: selection.from,
        selectedEquation: selection instanceof NodeSelection ? selection.from : -1,
      };
    },
    equalityFn: (a, b) =>
      a !== null &&
      b !== null &&
      a.caret === b.caret &&
      a.selectedEquation === b.selectedEquation &&
      sameOutline(a.outline, b.outline),
  });
  return live ?? NONE;
}
