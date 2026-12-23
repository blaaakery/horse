// Finding templates in the dialog: the type-to-filter box and the arrow keys.
import type { JSONContent } from "@tiptap/core";
import type { Template } from "./types";

function textOf(node: JSONContent): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "inlineMath" || node.type === "displayMath") return ` ${String(node.attrs?.latex ?? "")} `;
  return (node.content ?? []).map(textOf).join(node.type === "paragraph" || node.type === "heading" ? "" : " ");
}

/** Templates with every typed word in their name, description or contents; name matches first. */
export function filterTemplates(list: readonly Template[], query: string): Template[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const has = (text: string) => words.every((w) => text.toLowerCase().includes(w));
  const byName = list.filter((t) => has(t.name));
  return [...byName, ...list.filter((t) => !byName.includes(t) && has(`${t.name} ${t.description} ${textOf(t.content)}`))];
}

/** Where a card sits on screen. */
export interface Spot {
  left: number;
  top: number;
}

/** The card in the next row (dir 1) or the one above (-1), closest sideways. Stays put at the edge. */
export function nextRow(spots: readonly Spot[], from: number, dir: 1 | -1): number {
  const here = spots[from];
  if (!here) return 0;
  const beyond = spots.map((s, i) => ({ ...s, i })).filter((s) => (s.top - here.top) * dir > 1);
  if (beyond.length === 0) return from;
  const row = Math.min(...beyond.map((s) => s.top * dir));
  const inRow = beyond.filter((s) => Math.abs(s.top * dir - row) <= 1);
  return inRow.reduce((best, s) => (Math.abs(s.left - here.left) < Math.abs(best.left - here.left) ? s : best)).i;
}
