// Focus mode's optional dimming (DESIGN.md "Focus and ADHD-friendly
// details"): the paragraphs before the one you're writing are faded, so the
// current one stands out. This only marks them (class "is-earlier"); the CSS
// fades them only in focus mode with dimming on.
import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

/** The top-level blocks before the one containing `pos`, as [from, to] ranges. */
export function earlierBlocks(doc: PMNode, pos: number): [number, number][] {
  const current = doc.resolve(Math.min(pos, doc.content.size)).index(0);
  const out: [number, number][] = [];
  doc.forEach((child, offset, index) => {
    if (index < current) out.push([offset, offset + child.nodeSize]);
  });
  return out;
}

export const FocusDim = Extension.create({
  name: "focusDim",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("focusDim"),
        props: {
          decorations(state) {
            const ranges = earlierBlocks(state.doc, state.selection.from);
            return DecorationSet.create(
              state.doc,
              ranges.map(([from, to]) => Decoration.node(from, to, { class: "is-earlier" })),
            );
          },
        },
      }),
    ];
  },
});
