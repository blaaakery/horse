// What the document session needs from the live editor (see EditorLike in
// documentSession.ts), plus keeping track of where you are in each note.
import type { Editor } from "@tiptap/react";
import { Selection } from "@tiptap/pm/state";
import { mathFieldAt } from "../editor/nodes/mathView";
import type { DocumentSession, EditorLike } from "../io/documentSession";
import { SYMBOLS_FILE, noteSymbols } from "../math/symbols";
import { KEEP_EVENT } from "../ui/DiagramEditor";
import { headingAbove, loadPlaces, savePlaces, withPlace } from "./places";

/** How long the caret rests before we write down where it is. */
const REMEMBER_MS = 400;

function remember(editor: Editor, path: string): void {
  const pos = editor.state.selection.from;
  const heading = headingAbove(editor.state.doc, pos);
  savePlaces(withPlace(loadPlaces(), path, { pos, heading, at: Date.now() }));
}

function restore(editor: Editor, path: string): void {
  const place = loadPlaces().notes[path];
  const { doc } = editor.state;
  // A note you haven't been in starts at the top.
  const pos = Math.max(0, Math.min(place?.pos ?? 0, doc.content.size));
  const selection = Selection.near(doc.resolve(pos));
  editor.view.dispatch(editor.state.tr.setSelection(selection).scrollIntoView().setMeta("addToHistory", false));
}

/** The formula or diagram label being edited reaches the document a moment late. Don't wait. */
function flushTyping(editor: Editor): void {
  editor.view.dom.querySelectorAll(".diagram").forEach((el) => el.dispatchEvent(new CustomEvent(KEEP_EVENT)));
  const field = document.activeElement;
  if (!field || field.tagName !== "MATH-FIELD") return;
  editor.state.doc.descendants((node, pos) => {
    // Only the formula itself: its paragraph's DOM "has" the field too.
    const isMath = node.type.name === "inlineMath" || node.type.name === "displayMath";
    if (!isMath || mathFieldAt(editor.view, pos) !== field) return true;
    const latex = (field as Element & { value: string }).value;
    if (latex !== node.attrs.latex) {
      editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, latex }));
    }
    return false;
  });
}

export function noteBridge(editor: Editor): EditorLike {
  return {
    getJSON: () => editor.getJSON(),
    loadContent: (content) => {
      // Refuse what the editor can't show, rather than showing an empty page
      // that autosave would then write over the note.
      const whole = content.content?.length ? content : { type: "doc", content: [{ type: "paragraph" }] };
      try {
        editor.schema.nodeFromJSON(whole).check();
      } catch (err) {
        console.error("This note doesn't fit the editor", err);
        // eslint-disable-next-line preserve-caught-error -- the reader needs plain words; the cause is logged above
        throw new Error("It has something this version of horse can’t show. Update horse and try again.");
      }
      // Not an edit: no "changed" mark, and Undo can't take it back.
      editor.chain().setMeta("addToHistory", false).setContent(whole, { emitUpdate: false }).run();
    },
    getFiles: () => ({ [SYMBOLS_FILE]: noteSymbols.toFile() }),
    loadFiles: (extras) => noteSymbols.load(extras),
    flush: () => flushTyping(editor),
    leaving: (path) => remember(editor, path),
    opened: (path) => restore(editor, path),
  };
}

/** Keeps the place of the open note up to date. Returns a function that stops. */
export function trackPlace(editor: Editor, session: DocumentSession): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const now = () => {
    clearTimeout(timer);
    const { path } = session.getSnapshot();
    if (path && !editor.isDestroyed) remember(editor, path);
  };
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(now, REMEMBER_MS);
  };
  let path = session.getSnapshot().path;
  const unsubscribe = session.subscribe(() => {
    const next = session.getSnapshot().path;
    if (next !== path && ((path = next), next)) now();
  });
  editor.on("selectionUpdate", soon);
  editor.on("update", soon);
  window.addEventListener("pagehide", now);
  return () => {
    clearTimeout(timer);
    unsubscribe();
    editor.off("selectionUpdate", soon);
    editor.off("update", soon);
    window.removeEventListener("pagehide", now);
  };
}
