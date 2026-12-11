import { useEditorState, type Editor } from "@tiptap/react";
import { countCharacters, countWords, estimatePages, pageAt } from "./stats";

export interface DocumentStats {
  page: number;
  pages: number;
  words: number;
  characters: number;
}

const EMPTY: DocumentStats = { page: 1, pages: 1, words: 0, characters: 0 };

function measure(editor: Editor): DocumentStats {
  const { doc, selection } = editor.state;
  const text = doc.textBetween(0, doc.content.size, "\n", " ");

  // Page numbers come from the rendered height, so they need the DOM.
  // The view updates before TipTap re-runs this, so the numbers are current.
  let page = 1;
  let pages = 1;
  if (editor.isInitialized && !editor.isDestroyed) {
    const dom = editor.view.dom;
    pages = estimatePages(dom.scrollHeight);
    try {
      const caretTop = editor.view.coordsAtPos(selection.head).top;
      page = pageAt(caretTop - dom.getBoundingClientRect().top, pages);
    } catch {
      // coordsAtPos can throw while the view is mid-update; keep page 1.
    }
  }

  return { page, pages, words: countWords(text), characters: countCharacters(text) };
}

/** Live counts for the status bar. Re-computed after every edit and caret move. */
export function useDocumentStats(editor: Editor | null): DocumentStats {
  const stats = useEditorState({
    editor,
    selector: ({ editor: e }) => (e ? measure(e) : EMPTY),
    // Only re-render the status bar when a number actually changed.
    equalityFn: (a, b) =>
      a !== null &&
      b !== null &&
      a.page === b.page &&
      a.pages === b.pages &&
      a.words === b.words &&
      a.characters === b.characters,
  });
  return stats ?? EMPTY;
}
