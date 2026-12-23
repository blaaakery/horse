// Pasting text with $…$, $$…$$, \(…\) or \[…\] in it gives real formulas
// (src/math/latexPaste.ts decides what counts). Text copied inside horse is
// left exactly as it was: its formulas are already formulas.
import { Fragment, Slice, type Node as PMNode, type Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { openBlock, splitMath } from "../math/latexPaste";

/** A line's text with its formulas turned into inline math nodes. */
function inlineContent(content: Fragment, schema: Schema): Fragment {
  const out: PMNode[] = [];
  content.forEach((node) => {
    if (!node.isText) return void out.push(node);
    for (const piece of splitMath(node.text ?? "")) {
      if (piece.kind === "text") out.push(schema.text(piece.text, node.marks));
      else out.push(schema.nodes.inlineMath!.create({ latex: piece.latex }));
    }
  });
  return Fragment.fromArray(out);
}

/** The display formula a whole line is, if that's all it is. */
function wholeDisplay(line: string): string | null {
  const pieces = splitMath(line.trim());
  const only = pieces.length === 1 ? pieces[0]! : null;
  return only?.kind === "display" ? only.latex : null;
}

/** Convert a list of nodes. `top`: these sit directly in the pasted slice, so a line can become a display formula. */
export function convertMath(fragment: Fragment, schema: Schema, top: boolean): Fragment {
  const nodes: PMNode[] = [];
  fragment.forEach((n) => nodes.push(n));
  if (nodes[0]?.isInline) return inlineContent(fragment, schema);

  const display = (latex: string) => schema.nodes.displayMath!.create({ latex });
  const out: PMNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!;
    if (!node.isTextblock) {
      out.push(node.isLeaf ? node : node.copy(convertMath(node.content, schema, false)));
      continue;
    }
    if (top && node.type.name === "paragraph") {
      const close = openBlock(node.textContent);
      if (close) {
        // $$ on one line, the formula below it, $$ again: gather the lines.
        let end = i + 1;
        while (end < nodes.length && nodes[end]!.isTextblock && !nodes[end]!.textContent.includes(close)) end++;
        if (end < nodes.length && nodes[end]!.textContent.trim().endsWith(close)) {
          const lines = nodes.slice(i, end + 1).map((n) => n.textContent);
          const latex = lines.join("\n").trim().slice(2, -2).trim();
          if (latex) {
            out.push(display(latex));
            i = end;
            continue;
          }
        }
      }
      const latex = wholeDisplay(node.textContent);
      if (latex !== null) {
        out.push(display(latex));
        continue;
      }
    }
    out.push(node.copy(inlineContent(node.content, schema)));
  }
  return Fragment.fromArray(out);
}

export function pasteMathPlugin(): Plugin {
  // Set while a paste that came from ProseMirror (horse itself) is being read.
  let ours = false;
  return new Plugin({
    key: new PluginKey("pasteMath"),
    props: {
      transformPastedHTML(html) {
        ours = html.includes("data-pm-slice");
        return html;
      },
      transformPasted(slice, view, plain) {
        // ⇧⌘V asks for the text as it is, and dragging text around the note must not change it.
        const skip = ours || plain || view.dragging !== null;
        ours = false;
        if (skip) return slice;
        const { schema } = view.state;
        const content = convertMath(slice.content, schema, true);
        // A line that became a display formula is a whole block: close that end.
        const atom = (n: PMNode | null) => n?.type.name === "displayMath";
        return new Slice(content, atom(content.firstChild) ? 0 : slice.openStart, atom(content.lastChild) ? 0 : slice.openEnd);
      },
    },
  });
}
