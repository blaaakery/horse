// When the `@` equation list is open, and what picking from it does. The list
// itself is src/ui/EquationList.ts; the matching is src/math/referenceSearch.ts.
import type { Editor } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { newId } from "../graph/graphModel";
import { endsReference, referenceItems, startsReference } from "../math/referenceSearch";
import { EquationList } from "../ui/EquationList";
import { equationsIn } from "./equationPlugin";
import type { DisplayEquation } from "./numbering";

interface Open {
  /** Where the typed text starts: the `@`, or the caret when opened from the menu. */
  from: number;
  /** True if an `@` was typed. */
  at: boolean;
}

const key = new PluginKey<Open | null>("equationReferenceList");

/** What's been typed to narrow the list, or null if the list should close. */
function query(state: EditorState, open: Open): string | null {
  const { selection } = state;
  if (!selection.empty || open.from < 0 || selection.from < open.from) return null;
  const $from = state.doc.resolve(open.from);
  if (!$from.parent.isTextblock || !$from.sameParent(selection.$from)) return null;
  let typed = state.doc.textBetween(open.from, selection.from, "\n", "\ufffc");
  if (open.at) {
    if (!typed.startsWith("@")) return null;
    typed = typed.slice(1);
  }
  return endsReference(typed) ? null : typed;
}

/** Put a reference to `equation` over from..to, numbering the equation if it isn't yet. */
export function insertReference(view: EditorView, equation: DisplayEquation, from: number, to: number): void {
  const { state } = view;
  const node = state.doc.nodeAt(equation.pos);
  const ref = state.schema.nodes.equationRef;
  if (node?.type.name !== "displayMath" || !ref) return;
  const target = (node.attrs.mathId as string | null) || newId();
  const tr = state.tr;
  if (node.attrs.mathId !== target || !node.attrs.numbered) {
    tr.setNodeMarkup(equation.pos, undefined, { ...node.attrs, mathId: target, numbered: true });
  }
  tr.replaceWith(from, to, ref.create({ target }));
  tr.setSelection(TextSelection.create(tr.doc, from + 1)).setMeta(key, null);
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

/**
 * Insert ▸ Equation Reference…: open the list at the caret. False if the note
 * has no equations to point at.
 */
export function openEquationReference(editor: Editor): boolean {
  if (referenceItems(equationsIn(editor.state), "").length === 0) return false;
  // From inside a formula, step out of it first: references go in text.
  editor.storage.inlineMath.modes.active?.leave("forward");
  const { view } = editor;
  const tr = view.state.tr;
  if (!(tr.selection instanceof TextSelection) || !tr.selection.$from.parent.isTextblock) {
    // A selected formula or picture: go to the line after it.
    const after = tr.selection instanceof NodeSelection ? tr.selection.to : tr.selection.from;
    if (!tr.doc.resolve(after).nodeAfter?.isTextblock) tr.insert(after, view.state.schema.nodes.paragraph!.create());
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
  }
  tr.setSelection(TextSelection.create(tr.doc, tr.selection.to));
  view.dispatch(tr.setMeta(key, { from: tr.selection.from, at: false }).scrollIntoView());
  view.focus();
  return true;
}

export function referenceListPlugin(): Plugin<Open | null> {
  let list: EquationList | null = null;
  const close = (view: EditorView) => view.dispatch(view.state.tr.setMeta(key, null));

  return new Plugin<Open | null>({
    key,
    state: {
      init: () => null,
      apply(tr, prev, _old, state) {
        const meta = tr.getMeta(key) as Open | null | undefined;
        if (meta !== undefined) return meta;
        if (!prev) return null;
        const next = { at: prev.at, from: tr.mapping.map(prev.from, prev.at ? 1 : -1) };
        return query(state, next) === null ? null : next;
      },
    },
    props: {
      // Only a *typed* `@` opens the list; moving the caret next to an old one doesn't.
      handleTextInput(view, from, to, text) {
        if (text !== "@" || from !== to) return false;
        const $from = view.state.doc.resolve(from);
        const before = $from.parent.textBetween(0, $from.parentOffset, "\n", (leaf) => (leaf.type.name === "hardBreak" ? "\n" : "\ufffc"));
        // With nothing to point at there's no list at all, and `@` is just `@`.
        if (!startsReference(before) || referenceItems(equationsIn(view.state), "").length === 0) return false;
        view.dispatch(view.state.tr.insertText("@", from).setMeta(key, { from, at: true }).scrollIntoView());
        return true;
      },
      handleKeyDown(view, event) {
        const open = key.getState(view.state);
        if (!open || event.metaKey || event.ctrlKey || event.altKey) return false;
        const shown = list?.open === true;
        if (event.key === "Escape") {
          close(view);
        } else if (shown && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
          list?.move(event.key === "ArrowDown" ? 1 : -1);
        } else if (shown && (event.key === "Tab" || event.key === "Enter") && !event.shiftKey) {
          list?.pick();
        } else {
          return false;
        }
        event.stopPropagation(); // Esc closes the list, not Full Screen
        return true;
      },
      handleDOMEvents: {
        blur(view) {
          if (key.getState(view.state)) close(view);
          return false;
        },
      },
    },
    view(view) {
      const pick = (equation: DisplayEquation) => {
        const open = key.getState(view.state);
        if (open) insertReference(view, equation, open.from, view.state.selection.from);
      };
      const update = () => {
        const open = key.getState(view.state);
        const typed = open ? query(view.state, open) : null;
        const items = typed === null ? [] : referenceItems(equationsIn(view.state), typed);
        if (!open || items.length === 0) return list?.hide();
        // Made the first time it's needed, so there's only a list in the page once you've used one.
        list ??= new EquationList(pick);
        list.show(items, view.coordsAtPos(open.from), open.at);
      };
      const scrolled = (e: Event) => {
        // Scrolling the list itself doesn't move it.
        if (list?.open && !(e.target instanceof Element && e.target.closest(".eqlist"))) update();
      };
      window.addEventListener("scroll", scrolled, true);
      window.addEventListener("resize", update);
      return {
        update,
        destroy() {
          window.removeEventListener("scroll", scrolled, true);
          window.removeEventListener("resize", update);
          list?.destroy();
          list = null;
        },
      };
    },
  });
}
