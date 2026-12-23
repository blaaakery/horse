// Turning a display formula's number on or off.
import type { Editor } from "@tiptap/core";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";

/** Change `tr` to toggle the number of the display formula at `at`. False if there isn't one there. */
export function toggleNumber(tr: Transaction, at: number): boolean {
  const node = at < 0 ? null : tr.doc.nodeAt(at);
  if (node?.type.name !== "displayMath") return false;
  const selected = tr.selection instanceof NodeSelection && tr.selection.from === at;
  tr.setNodeMarkup(at, undefined, { ...node.attrs, numbered: !node.attrs.numbered });
  // A formula that was selected as a whole stays selected.
  if (selected) tr.setSelection(NodeSelection.create(tr.doc, at));
  return true;
}

export function toggleNumberAt(editor: Editor, at: number): void {
  const tr = editor.state.tr;
  if (toggleNumber(tr, at)) editor.view.dispatch(tr);
}

/**
 * ⌘⇧N can arrive twice for one press (the native menu's shortcut and the
 * page's own key), and two toggles would cancel out.
 */
const REPEAT_MS = 250;
let last = 0;

export function isKeyRepeat(now = Date.now()): boolean {
  if (now - last < REPEAT_MS) return true;
  last = now;
  return false;
}
