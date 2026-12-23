// The tree of the formula you're in (or have selected) and where the caret is
// in it. The structure pane draws it; the status bar names it.
import { useEffect, useReducer, useSyncExternalStore } from "react";
import { NodeSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { numberedEquations, type NumberedEquation } from "../editor/numbering";
import { mathFieldAt } from "../editor/nodes/mathView";
import type { MathfieldElement } from "../math/mathlive";
import { buildTree, chainAt, type TreeNode } from "../math/structure";

export interface FormulaView {
  tree: TreeNode;
  /** From the top row to the one the caret is on. Empty when the formula is only selected. */
  chain: TreeNode[];
  /** For the pane header: "eq (2)", "inline", "scratch". */
  header: string;
  /** The first step of the breadcrumb: "(2)", "inline", "scratch"… */
  place: string;
  mf: MathfieldElement;
  /** Is the keyboard in the formula? */
  typing: boolean;
}

const numbers = new WeakMap<PMNode, NumberedEquation[]>();

function numberAt(doc: PMNode, pos: number | undefined): number | null {
  if (pos === undefined) return null;
  let list = numbers.get(doc);
  if (!list) numbers.set(doc, (list = numberedEquations(doc)));
  return list.find((e) => e.pos === pos)?.n ?? null;
}

function view(editor: Editor, mf: MathfieldElement, kind: string, pos: number | undefined, typing: boolean): FormulaView {
  const n = numberAt(editor.state.doc, pos);
  const title = n !== null ? `equation (${n})` : kind === "inline" ? "formula" : kind === "scratch" ? "scratch line" : "equation";
  const header = n !== null ? `eq (${n})` : kind;
  const place = n !== null ? `(${n})` : kind === "display" ? "equation" : kind;
  let tree: TreeNode;
  try {
    tree = buildTree(mf, title);
  } catch (error) {
    // A shape we didn't expect: show the whole formula as one row rather than nothing.
    console.warn("Could not read the formula's structure", error);
    const latex = mf.getValue("latex");
    const all: [number, number] = [0, mf.lastOffset];
    const only: TreeNode = { kind: "leaf", label: "", latex, empty: false, range: all, children: [] };
    tree = { kind: "root", label: title, latex: "", empty: false, range: all, children: [only] };
  }
  let chain: TreeNode[] = [];
  if (typing) {
    const [from = mf.position, to = mf.position] = mf.selection.ranges[0] ?? [];
    chain = from === to ? chainAt(tree, mf.position, mf.position) : chainAt(tree, from, to);
  }
  return { tree, chain, header, place, mf, typing };
}

export function formulaView(editor: Editor): FormulaView | null {
  const field = editor.storage.inlineMath.modes.active;
  if (field) return view(editor, field.mf, field.kind, field.pos(), true);
  const { selection } = editor.state;
  if (!(selection instanceof NodeSelection)) return null;
  const name = selection.node.type.name;
  if (name !== "inlineMath" && name !== "displayMath") return null;
  const mf = mathFieldAt(editor.view, selection.from);
  return mf && view(editor, mf, name === "inlineMath" ? "inline" : "display", selection.from, false);
}

const never = () => () => {};
const zero = () => 0;

/** Draw again whenever the caret moves (in a formula or in the page). */
export function useCaretStructure(editor: Editor | null): FormulaView | null {
  const modes = editor?.storage.inlineMath.modes;
  useSyncExternalStore(modes?.subscribeCaret ?? never, modes?.getCaretSnapshot ?? zero);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!editor) return;
    editor.on("transaction", redraw);
    return () => void editor.off("transaction", redraw);
  }, [editor]);
  return editor && !editor.isDestroyed ? formulaView(editor) : null;
}
