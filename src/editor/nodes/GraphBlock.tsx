// The graph block (Milestone 6): a graph on its own line in the note,
// plotting formulas from the note (linked: edit the formula, the graph
// follows) or its own. Insert ▸ Graph makes one from the selected formula, or
// the nearest one above the caret. Select it to edit it in the Properties
// deck (GraphPanels.tsx).
import { Node, mergeAttributes, type Editor } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { useEffect, useReducer, useState } from "react";
import { moved, type Move } from "../../graph/act";
import { updateGraph, withVariables } from "../../graph/change";
import { fitNew } from "../../graph/fit";
import { DEFAULT_SIZE, DEFAULT_VIEW, currentLatex, newId, readGraph, type GraphAttrs } from "../../graph/graphModel";
import { isPolar, parameterNames, parseAll } from "../../graph/expression";
import { PX_PER_INCH, buildScene, envOf, variablesOf } from "../../graph/scene";
import { ExpressionField } from "../../ui/GraphField";
import { GraphLive } from "../../ui/GraphLive";
import { holdStill } from "../../ui/holdStill";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    graphBlock: {
      /** Insert ▸ Graph: a graph of the selected formula (or the nearest one above the caret). */
      insertGraph: () => ReturnType;
    };
  }
  interface Storage {
    graphBlock: {
      /** The graph that was clicked, so plain arrow keys pan it. */
      keys: number | null;
      /** A graph just inserted with no formula, whose field should take the keyboard. */
      focusNew: number | null;
    };
  }
}

/** Fit the window to what the graph draws (for a new graph, or a first expression). */
function fitToContent(graph: GraphAttrs, latex: string[]): GraphAttrs {
  const parsed = parseAll(latex);
  const variables = variablesOf(parameterNames(parsed), graph.variables);
  const items = parsed.flatMap((p) => (p.item ? [p.item] : []));
  // A polar graph keeps fitting itself.
  if (items.length === 0 || isPolar(parsed)) return { ...graph, variables };
  const trig = latex.some((l) => /\\(sin|cos|tan|sec|csc|cot)/.test(l));
  const window = fitNew(items, envOf(variables), trig, graph.width * PX_PER_INCH, graph.height * PX_PER_INCH);
  return { ...graph, variables, view: { ...graph.view, ...window } };
}

// The editor's storage is changed here, outside the component (it isn't React state).
function setStorage(editor: Editor, key: "keys" | "focusNew", pos: number | null): void {
  editor.storage.graphBlock[key] = pos;
}

function GraphBlockView({ node, editor, selected, getPos }: NodeViewProps) {
  // Linked formulas live elsewhere in the note, so redraw whenever the note changes.
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    editor.on("update", redraw);
    return () => void editor.off("update", redraw);
  }, [editor]);
  const graph = readGraph(node.attrs);
  const latex = currentLatex(editor.state.doc, graph.expressions);
  const empty = latex.every((e) => !e.latex.trim());

  const [wantsFocus] = useState(() => editor.storage.graphBlock.focusNew !== null && editor.storage.graphBlock.focusNew === getPos());
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (wantsFocus) setStorage(editor, "focusNew", null);
  }, [wantsFocus, editor]);

  const type = (value: string) => {
    const pos = getPos();
    if (pos === undefined) return;
    setTyping(true);
    const [first, ...rest] = graph.expressions;
    const expressions = [{ ...(first ?? { id: newId(), color: "l1" as const, source: null }), latex: value }, ...rest];
    updateGraph(editor, pos, { expressions }, true);
  };
  /** Leaving the field: now that there's a whole formula, fit the window to it. */
  const done = (byKey: boolean) => {
    const pos = getPos();
    if (pos === undefined || editor.isDestroyed) return;
    const now = editor.state.doc.nodeAt(pos);
    if (typing && now?.type.name === "graphBlock") {
      const g = readGraph(now.attrs);
      const next = fitToContent(g, g.expressions.map((e) => e.latex));
      updateGraph(editor, pos, { view: next.view, variables: withVariables(g.variables, next.variables) });
      setTyping(false);
    }
    if (byKey) editor.chain().focus().setNodeSelection(pos).run();
  };

  return (
    <NodeViewWrapper
      className={selected ? "graph-block is-selected" : "graph-block"}
      data-type="graph"
      contentEditable={false}
      onClick={() => {
        setStorage(editor, "keys", getPos() ?? null);
      }}
    >
      <GraphLive editor={editor} getPos={getPos} graph={graph} latex={latex} selected={selected} />
      {(empty || typing) && (
        <div className="graph__entry" data-graph-ui onPointerDown={holdStill}>
          Type a formula, like y = x², then Return
          <ExpressionField latex={latex[0]?.latex ?? ""} label="Graph formula" focus={wantsFocus} onChange={type} onDone={done} />
        </div>
      )}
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

const ARROWS: Record<string, Move> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
const KEYS: Record<string, Move> = { "+": "in", "=": "in", "-": "out", "−": "out", "0": "fit" };

/** +, − and 0 while a graph is selected; arrows too after clicking it (or with ⌥), Esc to move on. */
function graphKeys(editor: Editor): Plugin {
  return new Plugin({
    key: new PluginKey("graphKeys"),
    props: {
      handleKeyDown(view, event) {
        const { selection } = view.state;
        const storage = editor.storage.graphBlock;
        if (!(selection instanceof NodeSelection) || selection.node.type.name !== "graphBlock") {
          storage.keys = null;
          return false;
        }
        if (event.metaKey || event.ctrlKey) return false;
        if (event.key === "Escape" && storage.keys === selection.from) {
          storage.keys = null;
          return true;
        }
        const arrow = ARROWS[event.key];
        const move = arrow && (event.altKey || storage.keys === selection.from) && !event.shiftKey ? arrow : KEYS[event.key];
        if (!move) return false;
        event.preventDefault();
        const graph = readGraph(selection.node.attrs);
        const scene = buildScene(graph, currentLatex(view.state.doc, graph.expressions));
        updateGraph(editor, selection.from, { view: moved(graph, scene, move) });
        return true;
      },
    },
  });
}

export const GraphBlock = Node.create({
  name: "graphBlock",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addStorage() {
    return { keys: null as number | null, focusNew: null as number | null };
  },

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
    return ReactNodeViewRenderer(GraphBlockView, {
      // Sliders, buttons, handles and the formula field are theirs, not the editor's.
      stopEvent: ({ event }) => event.target instanceof Element && event.target.closest("[data-graph-ui]") !== null,
    });
  },

  addProseMirrorPlugins() {
    return [graphKeys(this.editor)];
  },

  addCommands() {
    return {
      insertGraph:
        () =>
        ({ editor, tr, dispatch }) => {
          const found = sourceFormula(editor);
          const src = found?.latex.trim() ? found : null;
          const mathId = src ? (src.mathId ?? newId()) : null;
          const latex = src?.latex ?? "";
          const blank: GraphAttrs = {
            expressions: [{ id: newId(), latex, color: "l1", source: mathId }],
            variables: [],
            view: DEFAULT_VIEW,
            ...DEFAULT_SIZE,
          };
          if (!dispatch) return true;
          const graph = fitToContent(blank, [latex]);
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
          editor.storage.graphBlock.focusNew = src ? null : at;
          dispatch(tr);
          return true;
        },
    };
  },
});
