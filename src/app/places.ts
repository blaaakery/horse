// Where you were in each note: the caret position, the heading above it, and
// when. Kept in app storage, never in the note, so looking at a note doesn't
// change its file. The barn's "Pick up where you left off" reads it, and
// opening a note puts the caret back.
import type { Node as PMNode } from "@tiptap/pm/model";

export interface Place {
  pos: number;
  /** The text of the heading you were under, or "". */
  heading: string;
  /** When you were last there, ms since 1970. */
  at: number;
}

export interface Places {
  /** The note you had open most recently. */
  last: string | null;
  notes: Record<string, Place>;
}

export const MAX_PLACES = 200;
const KEY = "horse.places";

export function parsePlaces(text: string | null): Places {
  const out: Places = { last: null, notes: {} };
  try {
    const data = JSON.parse(text ?? "") as { last?: unknown; notes?: unknown } | null;
    if (typeof data?.last === "string") out.last = data.last;
    if (typeof data?.notes === "object" && data.notes !== null) {
      for (const [path, value] of Object.entries(data.notes as Record<string, unknown>)) {
        const { pos, heading, at } = (value ?? {}) as Partial<Place>;
        if (typeof pos !== "number" || !Number.isFinite(pos)) continue;
        out.notes[path] = { pos, heading: typeof heading === "string" ? heading : "", at: typeof at === "number" ? at : 0 };
      }
    }
  } catch {
    // Missing or damaged: it's only a convenience.
  }
  return out;
}

/** Record where you are in `path`, keeping only the most recent notes. */
export function withPlace(places: Places, path: string, place: Place): Places {
  const entries = Object.entries({ ...places.notes, [path]: place })
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, MAX_PLACES);
  return { last: path, notes: Object.fromEntries(entries) };
}

/** A note was renamed or moved: its place goes with it. */
export function movedPlace(places: Places, from: string, to: string): Places {
  const { [from]: place, ...rest } = places.notes;
  return { last: places.last === from ? to : places.last, notes: place ? { ...rest, [to]: place } : rest };
}

/** The heading `pos` sits under (or is in). */
export function headingAbove(doc: PMNode, pos: number): string {
  let heading = "";
  doc.forEach((node, offset) => {
    if (offset < pos && node.type.name === "heading") heading = node.textContent.trim();
  });
  return heading;
}

export function loadPlaces(): Places {
  try {
    return parsePlaces(localStorage.getItem(KEY));
  } catch {
    return parsePlaces(null);
  }
}

export function savePlaces(places: Places): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(places));
  } catch (err) {
    console.warn("Could not remember where you were", err);
  }
}
