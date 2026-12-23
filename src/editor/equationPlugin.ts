// The live part of equation numbers. After a change to the note, one pass over
// it works out every number and hands it to the formula and reference node
// views as decorations. Nothing is stored in the file, and ProseMirror only
// redraws the views whose number actually changed.
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Mapping } from "@tiptap/pm/transform";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { dedupeMathIds } from "./mathIds";
import { displayEquations, refStates, refText, type DisplayEquation } from "./numbering";

export interface EquationState {
  equations: DisplayEquation[];
  decorations: DecorationSet;
}

const key = new PluginKey<EquationState>("equationNumbers");

/** What each reference in the note reads right now, for the plain-text clipboard. */
const labels = new WeakMap<PMNode, string>();
export const refLabel = (ref: PMNode): string => labels.get(ref) ?? "(?)";

/** The display formulas as of now (cached, so asking costs nothing). */
export function equationsIn(state: EditorState): readonly DisplayEquation[] {
  return key.getState(state)?.equations ?? displayEquations(state.doc);
}

function compute(doc: PMNode): EquationState {
  const equations = displayEquations(doc);
  const lookup = refStates(equations);
  const decorations: Decoration[] = [];
  for (const e of equations) {
    if (e.n === null) continue;
    decorations.push(Decoration.node(e.pos, e.pos + 1, { "data-eq-number": String(e.n) }, { eqNumber: e.n }));
  }
  doc.descendants((node, pos) => {
    if (node.type.name !== "equationRef") return true;
    const ref = lookup(node.attrs.target);
    labels.set(node, refText(ref));
    decorations.push(Decoration.node(pos, pos + 1, { "data-ref-state": ref.state }, { eqRef: ref.state, eqText: refText(ref) }));
    return false;
  });
  return { equations, decorations: DecorationSet.create(doc, decorations) };
}

export function equationPlugin(): Plugin<EquationState> {
  return new Plugin<EquationState>({
    key,
    state: {
      init: (_, state) => compute(state.doc),
      apply: (tr, prev) => (tr.docChanged ? compute(tr.doc) : prev),
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
    },
    appendTransaction(transactions, oldState, newState) {
      if (!transactions.some((t) => t.docChanged)) return null;
      const mapping = new Mapping();
      for (const t of transactions) mapping.appendMapping(t.mapping);
      const tr = newState.tr;
      return dedupeMathIds(tr, oldState.doc, mapping) ? tr : null;
    },
  });
}
