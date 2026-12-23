import { useEditorState, type Editor } from "@tiptap/react";
import { TEXT_AREA_HEIGHT, countCharacters, countWords, pageAtWithBreaks, pagesWithBreaks } from "./stats";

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
    // The note is at least one page's text area tall (Note.css), so its
    // min-height *is* that height, whatever the paper and margins.
    const perPage = parseFloat(getComputedStyle(dom).minHeight) || TEXT_AREA_HEIGHT;
    const breaks = Array.from(dom.querySelectorAll<HTMLElement>(":scope > .page-break"), (b) => b.offsetTop - dom.offsetTop);
    pages = pagesWithBreaks(dom.scrollHeight, breaks, perPage);
    try {
      const box = dom.getBoundingClientRect();
      const zoom = box.height / dom.offsetHeight || 1; // screen px per page px (View ▸ Zoom)
      const caretTop = editor.view.coordsAtPos(selection.head).top;
      page = pageAtWithBreaks((caretTop - box.top) / zoom, pages, breaks, perPage);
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
