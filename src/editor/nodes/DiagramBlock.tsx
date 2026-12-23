// Diagram blocks: boxes, ellipses, arrows and labels (DESIGN.md: Draw's default
// blue). Insert ▸ Diagram makes an empty one and starts drawing in it. This file
// is the block's place in the note; drawing is src/ui/DiagramEditor.tsx.
import { Node, mergeAttributes, type Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { useEffect, useMemo, useRef } from "react";
import { DEFAULT_HEIGHT, DEFAULT_WIDTH, readDiagram, type Diagram } from "../../diagram/model";
import { DiagramEditor, EDIT_EVENT } from "../../ui/DiagramEditor";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    diagramBlock: {
      /** Insert ▸ Diagram: an empty diagram on its own line, ready to draw in. */
      insertDiagram: () => ReturnType;
    };
  }
}

/** Start drawing in the diagram at `pos`, once it's on screen. */
export function editDiagramAt(editor: Editor, pos: number): void {
  let tries = 0;
  const attempt = () => {
    if (editor.isDestroyed) return;
    const dom = editor.view.nodeDOM(pos);
    const target = dom instanceof HTMLElement ? dom.querySelector(".diagram") : null;
    if (target) return void target.dispatchEvent(new CustomEvent(EDIT_EVENT));
    if (++tries < 30) requestAnimationFrame(attempt);
  };
  setTimeout(attempt);
}

function DiagramBlockView({ node, editor, getPos, selected }: NodeViewProps) {
  const diagram = useMemo(() => readDiagram(node.attrs), [node.attrs]);
  const wrapper = useRef<HTMLDivElement>(null);
  const position = (): number | undefined => (typeof getPos === "function" ? getPos() : undefined);

  // If undo takes the diagram away while drawing in it, the keys go back to the note.
  useEffect(() => {
    const el = wrapper.current;
    return () => {
      if (el?.contains(document.activeElement)) setTimeout(() => !editor.isDestroyed && editor.view.focus());
    };
  }, [editor]);

  const save = (d: Diagram, merge: boolean) => {
    const pos = position();
    if (pos === undefined) return;
    const { state, view } = editor;
    // Attribute steps, not setNodeMarkup: that replaces the node, and undo would
    // then lose the block's selection and drop you out of drawing.
    const tr = state.tr.setNodeAttribute(pos, "items", d.items).setNodeAttribute(pos, "height", d.height).setNodeAttribute(pos, "width", d.width);
    // The block stays selected; a change saved on the way out leaves the selection where it went.
    if (state.selection instanceof NodeSelection && state.selection.from === pos) tr.setSelection(NodeSelection.create(tr.doc, pos));
    // Each gesture is its own undo step, however quickly the next one follows.
    view.dispatch(merge ? tr : closeHistory(tr));
  };

  const selectBlock = () => {
    const pos = position();
    const { selection, tr, doc } = editor.state;
    if (pos === undefined || (selection instanceof NodeSelection && selection.from === pos)) return;
    editor.view.dispatch(tr.setSelection(NodeSelection.create(doc, pos)));
  };

  /** Esc or Done: the caret goes to the line below, making one if needed. */
  const leave = () => {
    const pos = position();
    if (pos === undefined) return;
    const { state, view } = editor;
    const after = pos + node.nodeSize;
    const tr = state.tr;
    if (!tr.doc.resolve(after).nodeAfter?.isTextblock) tr.insert(after, state.schema.nodes.paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
    view.dispatch(tr.scrollIntoView());
    view.focus();
  };

  return (
    <NodeViewWrapper ref={wrapper} className="diagram-block" data-type="diagram" contentEditable={false}>
      <DiagramEditor
        diagram={diagram}
        selected={selected}
        onCommit={save}
        onSelectBlock={selectBlock}
        onLeave={leave}
        onUndo={(redo) => void (redo ? editor.commands.redo() : editor.commands.undo())}
        noteElement={() => editor.view.dom}
      />
    </NodeViewWrapper>
  );
}

export const DiagramBlock = Node.create({
  name: "diagramBlock",
  group: "block",
  atom: true,
  selectable: true,
  // Dragging draws shapes; it mustn't drag the whole block away.
  draggable: false,

  addAttributes() {
    // Stored as JSON in the note (content.json); the HTML form is only for copy and paste.
    const json = (key: keyof Diagram, fallback: unknown) => ({
      default: fallback,
      parseHTML: (el: HTMLElement) => {
        try {
          return JSON.parse(el.getAttribute(`data-${key}`) ?? "null") ?? fallback;
        } catch {
          return fallback;
        }
      },
      renderHTML: (attrs: Record<string, unknown>) => ({ [`data-${key}`]: JSON.stringify(attrs[key]) }),
    });
    return { items: json("items", []), height: json("height", DEFAULT_HEIGHT), width: json("width", DEFAULT_WIDTH) };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="diagram"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "diagram" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DiagramBlockView, {
      // While drawing (and on the height grip) the events are the diagram's, not the note's.
      stopEvent: ({ event }) =>
        event.target instanceof Element && event.target.closest(".diagram--editing, .diagram__grip") !== null,
    });
  },

  addKeyboardShortcuts() {
    return {
      // Enter on a selected diagram draws in it.
      Enter: ({ editor }) => {
        const { selection } = editor.state;
        if (!(selection instanceof NodeSelection) || selection.node.type.name !== this.name) return false;
        editDiagramAt(editor, selection.from);
        return true;
      },
    };
  },

  addCommands() {
    return {
      insertDiagram:
        () =>
        ({ editor, tr, dispatch }) => {
          if (!dispatch) return true;
          const { $from } = tr.selection;
          // Take over an empty line; otherwise go after the block the caret is in.
          const empty = $from.depth === 1 && $from.parent.type.name === "paragraph" && $from.parent.childCount === 0;
          const at = empty ? $from.before() : $from.depth > 0 ? $from.after(1) : tr.selection.to;
          if (empty) tr.replaceWith(at, $from.after(), this.type.create());
          else tr.insert(at, this.type.create());
          if (!tr.doc.resolve(at + 1).nodeAfter) tr.insert(at + 1, editor.schema.nodes.paragraph.create());
          tr.setSelection(NodeSelection.create(tr.doc, at)).scrollIntoView();
          dispatch(tr);
          editDiagramAt(editor, at);
          return true;
        },
    };
  },
});
