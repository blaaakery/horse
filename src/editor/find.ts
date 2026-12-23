// Edit ▸ Find & Replace (⌘F): highlights every match in the note's text and
// steps through them. Formulas are skipped (their LaTeX isn't text you read),
// and a match never runs across a formula or from one paragraph into the next.
import { closeHistory } from "@tiptap/pm/history";
import { Extension, type Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export interface Match {
  from: number;
  to: number;
}

export interface FindState {
  query: string;
  caseSensitive: boolean;
  matches: Match[];
  /** Index into `matches` of the one that's "current" (selected), or -1. */
  current: number;
}

const EMPTY: FindState = { query: "", caseSensitive: false, matches: [], current: -1 };
export const findKey = new PluginKey<FindState>("find");

/** Every match of `query` in the document's text. */
export function findMatches(doc: PMNode, query: string, caseSensitive: boolean): Match[] {
  if (!query) return [];
  const needle = caseSensitive ? query : query.toLowerCase();
  const out: Match[] = [];
  doc.descendants((block, blockPos) => {
    if (!block.isTextblock) return true;
    // The block's text, with a stand-in character for anything that isn't text
    // (a formula), and where each character sits in the document.
    let text = "";
    const at: number[] = [];
    block.forEach((child, offset) => {
      const start = blockPos + 1 + offset;
      if (child.isText) {
        for (let i = 0; i < child.text!.length; i++) at.push(start + i);
        text += child.text;
      } else {
        at.push(start);
        text += "￼";
      }
    });
    const hay = caseSensitive ? text : text.toLowerCase();
    for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, i + needle.length)) {
      out.push({ from: at[i]!, to: at[i + needle.length - 1]! + 1 });
    }
    return false;
  });
  return out;
}

export const Find = Extension.create({
  name: "find",
  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findKey,
        state: {
          init: () => EMPTY,
          apply(tr, old) {
            const meta = tr.getMeta(findKey) as Partial<FindState> | undefined;
            if (!meta && !tr.docChanged) return old;
            const query = meta?.query ?? old.query;
            const caseSensitive = meta?.caseSensitive ?? old.caseSensitive;
            const matches = findMatches(tr.doc, query, caseSensitive);
            const wanted = meta?.current ?? old.current;
            const current = matches.length === 0 ? -1 : Math.min(Math.max(wanted, 0), matches.length - 1);
            return { query, caseSensitive, matches, current };
          },
        },
        props: {
          decorations(state) {
            const f = findKey.getState(state);
            if (!f || f.matches.length === 0) return DecorationSet.empty;
            return DecorationSet.create(
              state.doc,
              f.matches.map((m, i) =>
                Decoration.inline(m.from, m.to, { class: i === f.current ? "find-match find-match--current" : "find-match" }),
              ),
            );
          },
        },
      }),
    ];
  },
});

export function getFind(state: EditorState): FindState {
  return findKey.getState(state) ?? EMPTY;
}

/** Search for `query` (empty clears the highlights). Starts at the first match after the caret. */
export function setFind(editor: Editor, query: string, caseSensitive: boolean): void {
  const { state } = editor;
  const matches = findMatches(state.doc, query, caseSensitive);
  const after = matches.findIndex((m) => m.from >= state.selection.from);
  editor.view.dispatch(state.tr.setMeta(findKey, { query, caseSensitive, current: after === -1 ? 0 : after }));
}

/** Go to the next (+1) or previous (-1) match, wrapping around, and select it. */
export function findStep(editor: Editor, by: 1 | -1): void {
  const f = getFind(editor.state);
  if (f.matches.length === 0) return;
  const current = (f.current + by + f.matches.length) % f.matches.length;
  selectMatch(editor, current);
}

function selectMatch(editor: Editor, index: number): void {
  const m = getFind(editor.state).matches[index];
  if (!m) return;
  const tr = editor.state.tr.setMeta(findKey, { current: index });
  tr.setSelection(TextSelection.create(tr.doc, m.from, m.to)).scrollIntoView();
  editor.view.dispatch(tr);
}

/** Replace the current match with `text`, then move on to the next one. */
export function replaceCurrent(editor: Editor, text: string): void {
  const f = getFind(editor.state);
  const m = f.matches[f.current];
  if (!m) return;
  editor.view.dispatch(closeHistory(editor.state.tr).insertText(text, m.from, m.to).setMeta(findKey, { current: f.current }));
  if (getFind(editor.state).matches.length > 0) selectMatch(editor, getFind(editor.state).current);
}

/** Replace every match with `text`. Returns how many were replaced. One step for Undo. */
export function replaceAll(editor: Editor, text: string): number {
  const { matches } = getFind(editor.state);
  if (matches.length === 0) return 0;
  const tr = closeHistory(editor.state.tr); // its own Undo step
  // From the end backwards, so earlier positions stay right.
  for (const m of [...matches].reverse()) tr.insertText(text, m.from, m.to);
  editor.view.dispatch(tr);
  return matches.length;
}
