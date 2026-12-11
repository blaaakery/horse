// What the Start Center shows for each note: a "card" with the title, a few
// lines of text and the first formula. Built from the note's own content, so
// it needs no stored thumbnail yet (real page thumbnails come later).
import type { JSONContent } from "@tiptap/core";
import { baseName, type FileBackend } from "./files";
import { readMnote } from "./mnote";

export interface NoteCard {
  path: string;
  /** File name without ".mnote". */
  name: string;
  /** The folder it lives in (its notebook), or "" if unknown. */
  notebook: string;
  /** ISO date-time of the last save. */
  modified: string;
  /** Up to PREVIEW_LINES lines of plain text. */
  lines: string[];
  /** The first formula's LaTeX, or "". */
  math: string;
  /** All the note's text and formulas, lower-cased, for searching. */
  searchText: string;
}

export const PREVIEW_LINES = 5;

interface Collected {
  lines: string[];
  math: string[];
  text: string[];
}

function walk(node: JSONContent, out: Collected): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "inlineMath" || node.type === "displayMath") {
    const latex = String(node.attrs?.latex ?? "");
    if (latex) out.math.push(latex);
    return latex;
  }
  return (node.content ?? []).map((child) => walk(child, out)).join("");
}

/** Reads a note's content into preview lines, formulas and search text. */
export function previewOf(doc: JSONContent): { lines: string[]; math: string; searchText: string } {
  const out: Collected = { lines: [], math: [], text: [] };
  const visit = (node: JSONContent): void => {
    const isBlockOfText = node.type === "paragraph" || node.type === "heading" || node.type === "blockquote";
    if (isBlockOfText) {
      const line = walk(node, out).trim();
      if (line) out.lines.push(line);
      return;
    }
    // Lists, quotes, tables… hold blocks: look inside.
    (node.content ?? []).forEach(visit);
  };
  visit(doc);
  return {
    lines: out.lines.slice(0, PREVIEW_LINES),
    math: out.math[0] ?? "",
    searchText: [...out.lines, ...out.math].join("\n").toLowerCase(),
  };
}

function folderOf(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts.length > 1 ? parts[parts.length - 2] : "";
}

/**
 * Reads each path into a card. A note that can't be read is left out (it
 * shouldn't hide all the others), but the failures are returned so the screen
 * can say how many.
 */
export async function loadCards(
  files: Pick<FileBackend, "read">,
  paths: string[],
): Promise<{ cards: NoteCard[]; failed: string[] }> {
  const cards: NoteCard[] = [];
  const failed: string[] = [];
  await Promise.all(
    paths.map(async (path) => {
      try {
        const note = readMnote(await files.read(path));
        cards.push({
          path,
          name: baseName(path),
          notebook: folderOf(path),
          modified: note.meta.modified,
          ...previewOf(note.content),
        });
      } catch {
        failed.push(path);
      }
    }),
  );
  return { cards, failed };
}

export type SortOrder = "modified" | "name";

/** Newest first, or A to Z. Doesn't change the list it's given. */
export function sortCards(cards: NoteCard[], order: SortOrder): NoteCard[] {
  const copy = [...cards];
  if (order === "name") return copy.sort((a, b) => a.name.localeCompare(b.name));
  return copy.sort((a, b) => (a.modified < b.modified ? 1 : a.modified > b.modified ? -1 : a.name.localeCompare(b.name)));
}

/** Keeps cards whose name, text or formulas contain every word you typed. */
export function filterCards(cards: NoteCard[], query: string): NoteCard[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return cards;
  return cards.filter((c) => {
    const haystack = `${c.name.toLowerCase()}\n${c.searchText}`;
    return words.every((w) => haystack.includes(w));
  });
}
