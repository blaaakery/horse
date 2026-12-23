// Changing a graph block in the note. While something is moving (a drag, a
// slider, the play button) the change is only a preview, shared by the graph
// and the Graph panel; it is written to the document once, when it stops, so
// one gesture is one undo step.
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";
import type { GraphAttrs, GraphVariable } from "./graphModel";

export interface Preview {
  pos: number;
  /** The graph's first expression, so a preview is never written to a different graph. */
  of: string;
  patch: Partial<GraphAttrs>;
}

interface Store {
  value: Preview | null;
  listeners: Set<() => void>;
}

const stores = new WeakMap<Editor, Store>();

function storeOf(editor: Editor): Store {
  let store = stores.get(editor);
  if (!store) {
    const made: Store = { value: null, listeners: new Set() };
    stores.set(editor, made);
    // Keep pointing at the same graph if text is added or removed above it.
    editor.on("transaction", ({ transaction }) => {
      if (made.value && transaction.docChanged) made.value = { ...made.value, pos: transaction.mapping.map(made.value.pos) };
    });
    store = made;
  }
  return store;
}

const tell = (s: Store) => s.listeners.forEach((l) => l());

export function subscribePreview(editor: Editor, listener: () => void): () => void {
  const s = storeOf(editor);
  s.listeners.add(listener);
  return () => void s.listeners.delete(listener);
}

export const getPreview = (editor: Editor): Preview | null => storeOf(editor).value;

export function setPreview(editor: Editor, pos: number, patch: Partial<GraphAttrs>): void {
  const s = storeOf(editor);
  if (s.value && s.value.pos !== pos) commitPreview(editor);
  s.value = { pos, of: graphId(editor, pos), patch: { ...s.value?.patch, ...patch } };
  tell(s);
}

/** Write the preview into the document, if there is one. */
export function commitPreview(editor: Editor): void {
  const s = storeOf(editor);
  const preview = s.value;
  if (!preview) return;
  s.value = null;
  // Another note may have been opened meanwhile; its graph is not ours.
  if (!editor.isDestroyed && graphId(editor, preview.pos) === preview.of) updateGraph(editor, preview.pos, preview.patch);
  tell(s);
}

const lastTyped = new WeakMap<Editor, number>();

/**
 * Typing undoes a burst at a time (the editor's history does that), but the
 * first keystroke of a burst must not be lumped in with whatever came before,
 * like inserting the graph: undoing a word would remove the graph.
 */
export function typingStep(editor: Editor, tr: Transaction): void {
  const now = Date.now();
  if (now - (lastTyped.get(editor) ?? 0) > 500) closeHistory(tr);
  lastTyped.set(editor, now);
}

function graphId(editor: Editor, pos: number): string {
  const node = pos < editor.state.doc.content.size ? editor.state.doc.nodeAt(pos) : null;
  const first: unknown = Array.isArray(node?.attrs.expressions) ? node.attrs.expressions[0] : null;
  return node?.type.name === "graphBlock" ? String((first as { id?: unknown } | null)?.id ?? "") : "none";
}

/**
 * Change a graph's attributes, keeping it selected if it was. Each change is its
 * own undo step, except typing (`typing`), which undoes a burst at a time.
 */
export function updateGraph(editor: Editor, pos: number, patch: Partial<GraphAttrs>, typing = false): void {
  if (editor.isDestroyed) return;
  const { state } = editor;
  const node = state.doc.nodeAt(pos);
  if (!node || node.type.name !== "graphBlock") return;
  const next = { ...node.attrs, ...patch };
  if (JSON.stringify(next) === JSON.stringify(node.attrs)) return;
  const selected = state.selection instanceof NodeSelection && state.selection.from === pos;
  const tr = state.tr.setNodeMarkup(pos, undefined, next);
  if (typing) typingStep(editor, tr);
  else {
    closeHistory(tr);
    lastTyped.delete(editor);
  }
  if (selected) tr.setSelection(NodeSelection.create(tr.doc, pos));
  editor.view.dispatch(tr);
}

/** The stored sliders with these ones replaced or added. */
export function withVariables(stored: readonly GraphVariable[], next: readonly GraphVariable[]): GraphVariable[] {
  return [...stored.filter((v) => !next.some((n) => n.name === v.name)), ...next];
}
