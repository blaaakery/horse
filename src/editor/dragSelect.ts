// Drag-selecting keeps going when the mouse leaves the text, like Writer.
// The browser alone stops (or drops the selection) as soon as the pointer is
// over the page margin or the gray area around the page: that point isn't
// inside the editable text, so ProseMirror throws the selection away. Here,
// while a drag that started in the text is under way, the pointer is pinned
// to the nearest spot inside the text, and the selection follows it.
import { Extension } from "@tiptap/core";
import { Plugin, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

/** Keep a point just inside the editor's box, so it maps to a text position. */
function clampInto(view: EditorView, x: number, y: number): { left: number; top: number } {
  const r = view.dom.getBoundingClientRect();
  return {
    left: Math.min(Math.max(x, r.left + 1), r.right - 1),
    top: Math.min(Math.max(y, r.top + 1), r.bottom - 1),
  };
}

function startDrag(view: EditorView, down: MouseEvent): void {
  const anchorAt = view.posAtCoords({ left: down.clientX, top: down.clientY });
  if (!anchorAt) return;
  const anchor = anchorAt.pos;
  const r = () => view.dom.getBoundingClientRect();

  const move = (e: MouseEvent) => {
    const box = r();
    const inside = e.clientX > box.left && e.clientX < box.right && e.clientY > box.top && e.clientY < box.bottom;
    if (inside) return; // the browser handles it normally inside the text
    // Above the text: the start of the line the pointer is level with, or
    // the very start; below: the end. Sideways: the same line's edge.
    const head = view.posAtCoords(clampInto(view, e.clientX, e.clientY))?.pos;
    if (head === undefined) return;
    e.preventDefault();
    const sel = TextSelection.create(view.state.doc, anchor, head);
    if (!sel.eq(view.state.selection)) view.dispatch(view.state.tr.setSelection(sel));
  };
  const up = () => {
    document.removeEventListener("mousemove", move, true);
    document.removeEventListener("mouseup", up, true);
  };
  document.addEventListener("mousemove", move, true);
  document.addEventListener("mouseup", up, true);
}

export const DragSelect = Extension.create({
  name: "dragSelect",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleDOMEvents: {
            mousedown: (view, e) => {
              if (e.button === 0 && !e.shiftKey && e.detail === 1) startDrag(view, e);
              return false; // ProseMirror still places the caret as usual
            },
          },
        },
      }),
    ];
  },
});
