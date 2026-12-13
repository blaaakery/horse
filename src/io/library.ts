// What the Start Center shows for each note: a "card" with the title, a few
// lines of text and the first formula. Built from the note's own content, so
// it needs no stored thumbnail yet (real page thumbnails come later).
import type { JSONContent } from "@tiptap/core";
import { baseName, type FileBackend } from "./files";
import { readHorseNote } from "./horseNote";

export interface NoteCard {
  path: string;
  /** File name without ".horse". */
  name: string;
  /** The folder it lives in (its stall), or "" if unknown. */
  stall: string;
  /** ISO date-time of the last save. */
  modified: string;
  /** Up to PREVIEW_LINES lines; each is text with formulas (inline ones) as separate pieces. */
  lines: CardLine[];
  /** The first formula that isn't already shown in `lines` (LaTeX), or "". */
  math: string;
  /** All the note's text and formulas, lower-cased, for searching. */
  searchText: string;
}

/** A piece of a preview line: plain text, or a formula to typeset. */
export type CardPiece = string | { latex: string };
export type CardLine = CardPiece[];

export const PREVIEW_LINES = 5;

interface Collected {
  lines: CardLine[];
  math: string[];
}

function walk(node: JSONContent, out: Collected): CardLine {
  if (node.type === "text") return [node.text ?? ""];
  if (node.type === "inlineMath" || node.type === "displayMath") {
    const latex = String(node.attrs?.latex ?? "");
    if (!latex) return [];
    out.math.push(latex);
    return [{ latex }];
  }
  return (node.content ?? []).flatMap((child) => walk(child, out));
}

/** Joins neighbouring text, trims the ends, and drops empty text. */
function tidy(line: CardLine): CardLine {
  const merged: CardLine = [];
  for (const piece of line) {
    const last = merged[merged.length - 1];
    if (typeof piece === "string" && typeof last === "string") merged[merged.length - 1] = last + piece;
    else merged.push(piece);
  }
  const first = merged[0];
  if (typeof first === "string") merged[0] = first.trimStart();
  const end = merged.length - 1;
  const last = merged[end];
  if (typeof last === "string") merged[end] = last.trimEnd();
  return merged.filter((piece) => piece !== "");
}

/** The line as plain text, with formulas as their LaTeX (for searching). */
function plain(line: CardLine): string {
  return line.map((piece) => (typeof piece === "string" ? piece : piece.latex)).join("");
}

/** Reads a note's content into preview lines, formulas and search text. */
export function previewOf(doc: JSONContent): { lines: CardLine[]; math: string; searchText: string } {
  const out: Collected = { lines: [], math: [] };
  const visit = (node: JSONContent): void => {
    const isBlockOfText = node.type === "paragraph" || node.type === "heading" || node.type === "blockquote";
    if (isBlockOfText) {
      const line = tidy(walk(node, out));
      if (line.length > 0) out.lines.push(line);
      return;
    }
    // A display equation is a block of its own, with no text inside it.
    if (node.type === "displayMath") {
      walk(node, out);
      return;
    }
    // Lists, quotes, tables… hold blocks: look inside.
    (node.content ?? []).forEach(visit);
  };
  visit(doc);
  const lines = out.lines.slice(0, PREVIEW_LINES);
  // A formula already typeset inside a shown line needn't be shown again below it.
  const shown = new Set(lines.flatMap((line) => line.flatMap((piece) => (typeof piece === "string" ? [] : [piece.latex]))));
  return {
    lines,
    math: out.math.find((latex) => !shown.has(latex)) ?? "",
    searchText: [...out.lines.map(plain), ...out.math].join("\n").toLowerCase(),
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
        const note = readHorseNote(await files.read(path));
        cards.push({
          path,
          name: baseName(path),
          stall: folderOf(path),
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
