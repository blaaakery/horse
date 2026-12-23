// Insert ▸ Page Break (⌘⇧↵): what follows starts on a new page in Print and PDF.
// On screen it's a thin labelled line (Note.css), because the page is one long column.
import { Node, mergeAttributes } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pageBreak: { insertPageBreak: () => ReturnType };
  }
}

export const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  selectable: true,

  parseHTML() {
    return [{ tag: 'div[data-type="page-break"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "page-break", class: "page-break" })];
  },
  addCommands() {
    return {
      insertPageBreak:
        () =>
        ({ state, tr, dispatch }) => {
          const { $from } = state.selection;
          if ($from.depth < 1) return false;
          if (!dispatch) return true;
          // After the whole block you're in (a list or table can't be cut in half),
          // and there's always a line below it to type on.
          const at = $from.after(1);
          tr.insert(at, this.type.create());
          const below = at + 1;
          if (!tr.doc.resolve(below).nodeAfter?.isTextblock) tr.insert(below, state.schema.nodes.paragraph.create());
          tr.setSelection(TextSelection.create(tr.doc, below + 1)).scrollIntoView();
          return true;
        },
    };
  },
});
