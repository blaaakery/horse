// The graph block (Milestone 6): a graph on its own line in the note,
// plotting formulas from the note (linked: edit the formula, the graph
// follows) or its own. Insert ▸ Graph makes one from the selected formula, or
// the nearest one above the caret. Select it to edit it in the Properties
// deck (GraphPanels.tsx).
import { Node, mergeAttributes, type Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { useEffect, useReducer } from "react";
import { GraphParseError, toPlottable } from "../../graph/evaluate";
import { DEFAULT_SIZE, DEFAULT_VIEW, currentLatex, defaultVariable, newId, readGraph, type GraphAttrs } from "../../graph/graphModel";
import { GraphView } from "../../ui/GraphView";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    graphBlock: {
      /** Insert ▸ Graph: a graph of the selected formula (or the nearest one above the caret). */
      insertGraph: () => ReturnType;
    };
  }
}

function GraphBlockView({ node, editor, selected }: NodeViewProps) {
  // Linked formulas live elsewhere in the note, so redraw whenever the note changes.
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    editor.on("update", redraw);
    return () => void editor.off("update", redraw);
  }, [editor]);
  const graph = readGraph(node.attrs);
  const latex = currentLatex(editor.state.doc, graph.expressions);
  return (
    <NodeViewWrapper className={selected ? "graph-block is-selected" : "graph-block"} data-type="graph" contentEditable={false}>
      <GraphView graph={graph} latex={latex} />
    </NodeViewWrapper>
  );
}

/** The formula a new graph should plot: the selected one, else the last one before the caret. */
function sourceFormula(editor: Editor): { pos: number; latex: string; mathId: string | null } | null {
  const { selection, doc } = editor.state;
  if (selection instanceof NodeSelection && ["inlineMath", "displayMath"].includes(selection.node.type.name)) {
    return { pos: selection.from, latex: String(selection.node.attrs.latex ?? ""), mathId: selection.node.attrs.mathId as string | null };
  }
  let found: { pos: number; latex: string; mathId: string | null } | null = null;
  doc.nodesBetween(0, selection.from, (n, pos) => {
    if (n.type.name === "inlineMath" || n.type.name === "displayMath") {
      found = { pos, latex: String(n.attrs.latex ?? ""), mathId: n.attrs.mathId as string | null };
    }
  });
  return found;
}

/** Sliders for a formula's free letters, with friendlier starting values for an orbit's e. */
function variablesFor(latex: string) {
  try {
    return toPlottable(latex).parameters.map((name) => (name === "e" ? { name, value: 0.5, min: 0, max: 0.99 } : defaultVariable(name)));
  } catch (err) {
    if (err instanceof GraphParseError) return [];
    throw err;
  }
}

export const GraphBlock = Node.create({
  name: "graphBlock",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    // Stored as JSON in the note (content.json); the HTML form is only for copy and paste.
    const json = (key: keyof GraphAttrs, fallback: unknown) => ({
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
    return {
      expressions: json("expressions", []),
      variables: json("variables", []),
      view: json("view", DEFAULT_VIEW),
      width: json("width", DEFAULT_SIZE.width),
      height: json("height", DEFAULT_SIZE.height),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="graph"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-type": "graph" })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(GraphBlockView);
  },

  addCommands() {
    return {
      insertGraph:
        () =>
        ({ editor, tr, dispatch }) => {
          const src = sourceFormula(editor);
          const mathId = src ? (src.mathId ?? newId()) : null;
          const latex = src?.latex || "y=x^2";
          const graph: GraphAttrs = {
            expressions: [{ id: newId(), latex, color: "l1", source: mathId }],
            variables: variablesFor(latex),
            view: DEFAULT_VIEW,
            ...DEFAULT_SIZE,
          };
          if (!dispatch) return true;
          if (src && mathId && !src.mathId) {
            const n = tr.doc.nodeAt(src.pos);
            if (n) tr.setNodeMarkup(src.pos, undefined, { ...n.attrs, mathId });
          }
          // On its own line after the formula's top-level block (or the caret's).
          const from = src ? src.pos : tr.selection.from;
          const $at = tr.doc.resolve(from);
          const at = $at.depth > 0 ? $at.after(1) : from + (tr.doc.nodeAt(from)?.nodeSize ?? 0);
          tr.insert(at, this.type.create(graph));
          tr.setSelection(NodeSelection.create(tr.doc, at)).scrollIntoView();
          dispatch(tr);
          return true;
        },
    };
  },
});
