// Keeping `mathId` unique. References and graph links find a formula by its id,
// so a pasted *copy* of a formula must not answer to the original's id.
//
// The rule: the formula that was already there keeps the id; every new one with
// the same id gets a fresh one. If the original is gone (cut and paste), the
// pasted formula keeps the id, so its references still find it. References
// copied along with a formula are pointed at the copy.
import type { Node as PMNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import type { Mapping } from "@tiptap/pm/transform";
import { newId } from "../graph/graphModel";

interface Found {
  node: PMNode;
  pos: number;
}

const isMath = (n: PMNode): boolean => n.type.name === "inlineMath" || n.type.name === "displayMath";

function collect(doc: PMNode): { math: Found[]; refs: Found[] } {
  const math: Found[] = [];
  const refs: Found[] = [];
  doc.descendants((node, pos) => {
    if (isMath(node) && node.attrs.mathId) math.push({ node, pos });
    else if (node.type.name === "equationRef") refs.push({ node, pos });
    return true;
  });
  return { math, refs };
}

/**
 * Add the fixes to `tr` (a transaction on the new doc). `before` and `mapping`
 * say what the doc was and how positions moved. True if anything changed.
 */
export function dedupeMathIds(tr: Transaction, before: PMNode, mapping: Mapping): boolean {
  const now = collect(tr.doc);
  const groups = new Map<string, Found[]>();
  for (const f of now.math) {
    const id = String(f.node.attrs.mathId);
    const group = groups.get(id);
    if (group) group.push(f);
    else groups.set(id, [f]);
  }
  if (![...groups.values()].some((g) => g.length > 1)) return false;

  const old = collect(before);
  /** Old id -> the id its first copy got. */
  const renamed = new Map<string, string>();
  for (const [id, group] of groups) {
    if (group.length < 2) continue;
    const originals = old.math.filter((f) => f.node.attrs.mathId === id);
    const moved = new Set(originals.map((f) => mapping.map(f.pos, 1)));
    const same = new Set(originals.map((f) => f.node));
    const keeper = group.find((f) => moved.has(f.pos)) ?? group.find((f) => same.has(f.node)) ?? group[0]!;
    for (const f of group) {
      if (f === keeper) continue;
      const fresh = newId();
      if (!renamed.has(id)) renamed.set(id, fresh);
      tr.setNodeMarkup(f.pos, undefined, { ...f.node.attrs, mathId: fresh });
    }
  }

  const oldRefs = new Set(old.refs.map((f) => mapping.map(f.pos, 1)));
  for (const f of now.refs) {
    const target = renamed.get(String(f.node.attrs.target));
    if (target && !oldRefs.has(f.pos)) tr.setNodeMarkup(f.pos, undefined, { ...f.node.attrs, target });
  }
  return true;
}
