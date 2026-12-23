// The .horse file format (docs/ARCHITECTURE.md, D-003).
//
// A .horse file is a zip holding plain JSON, so it stays readable and easy to
// debug:
//
//   manifest.json   { format: "horse", version, app }
//   content.json    the TipTap document
//   meta.json       { title, stall, created, modified, tags }
//   symbols.json    (optional) what the note's letters mean (src/math/symbols.ts)
//   thumbnail.png   (optional) first page, for the Start Center
//   assets/...      (optional) images
//
// This file only turns a note into bytes and back. Where the bytes are kept
// (dialogs, folders) is src/io/files.ts, so everything here can be unit-tested
// without a window.
import type { JSONContent } from "@tiptap/core";
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";

/** The version this build writes. Bump it when the content shape changes, and add a migration. */
export const NOTE_VERSION = 2;

export interface HorseNoteMeta {
  title: string;
  stall: string;
  /** ISO 8601 date-times. */
  created: string;
  modified: string;
  tags: string[];
}

export interface HorseNote {
  content: JSONContent;
  meta: HorseNoteMeta;
  /**
   * Every other file in the zip (thumbnail.png, assets/…), kept as bytes so
   * that opening and re-saving a note never throws away something we don't
   * look at yet.
   */
  extras: Record<string, Uint8Array>;
}

export type HorseNoteErrorCode =
  | "not-a-zip"
  | "missing-file"
  | "bad-json"
  | "wrong-format"
  | "newer-version";

/** A file we can't open, with a code the UI can turn into a plain message. */
export class HorseNoteError extends Error {
  readonly code: HorseNoteErrorCode;
  constructor(code: HorseNoteErrorCode, message: string) {
    super(message);
    this.name = "HorseNoteError";
    this.code = code;
  }
}

/**
 * Upgrades the document from version N to N+1.
 * 1 -> 2 only added things (diagrams, equation references, page breaks,
 * checklists, symbols.json), so old notes need no change. The number still went
 * up so that an older horse says "update horse" instead of dropping them.
 */
export type Migration = (content: JSONContent) => JSONContent;
export const MIGRATIONS: Record<number, Migration> = {};

/**
 * Bring `content` from version `from` up to version `to`, one step at a time.
 * `migrations[n]` upgrades from n to n+1; a missing step means that version
 * didn't change the content, so it passes through.
 */
export function migrateContent(
  content: JSONContent,
  from: number,
  to: number = NOTE_VERSION,
  migrations: Record<number, Migration> = MIGRATIONS,
): JSONContent {
  let result = content;
  for (let v = from; v < to; v++) {
    const step = migrations[v];
    if (step) result = step(result);
  }
  return result;
}

const REQUIRED = ["manifest.json", "content.json", "meta.json"] as const;

/** A fresh, empty set of metadata for a new note. */
export function newMeta(title = "Untitled", stall = "", now: Date = new Date()): HorseNoteMeta {
  const stamp = now.toISOString();
  return { title, stall, created: stamp, modified: stamp, tags: [] };
}

/** Turn a note into the bytes of a .horse file. `app` is e.g. "horse 0.1.0". */
export function writeHorseNote(note: HorseNote, app: string): Uint8Array {
  const json = (value: unknown) => strToU8(JSON.stringify(value, null, 2));
  const files: Zippable = {
    ...note.extras,
    "manifest.json": json({ format: "horse", version: NOTE_VERSION, app }),
    "content.json": json(note.content),
    "meta.json": json(note.meta),
  };
  return zipSync(files);
}

function parseJson(name: string, bytes: Uint8Array): unknown {
  try {
    return JSON.parse(strFromU8(bytes));
  } catch {
    throw new HorseNoteError("bad-json", `${name} isn't valid JSON.`);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Read the bytes of a .horse file. Throws HorseNoteError if it isn't one we can open. */
export function readHorseNote(bytes: Uint8Array): HorseNote {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new HorseNoteError("not-a-zip", "This file isn't a horse note (it isn't a zip file).");
  }
  for (const name of REQUIRED) {
    if (!files[name]) throw new HorseNoteError("missing-file", `This note is missing ${name}.`);
  }

  const manifest = parseJson("manifest.json", files["manifest.json"]);
  if (!isObject(manifest) || manifest.format !== "horse" || typeof manifest.version !== "number") {
    throw new HorseNoteError("wrong-format", "This file isn't a horse note.");
  }
  if (manifest.version > NOTE_VERSION) {
    throw new HorseNoteError(
      "newer-version",
      "This note was made by a newer version of horse. Update horse to open it.",
    );
  }

  const content = parseJson("content.json", files["content.json"]);
  if (!isObject(content) || content.type !== "doc") {
    throw new HorseNoteError("bad-json", "content.json isn't a horse document.");
  }
  const meta = parseJson("meta.json", files["meta.json"]);
  if (!isObject(meta)) throw new HorseNoteError("bad-json", "meta.json isn't valid.");

  const extras: Record<string, Uint8Array> = {};
  for (const [name, data] of Object.entries(files)) {
    if (!(REQUIRED as readonly string[]).includes(name)) extras[name] = data;
  }

  const fallback = newMeta();
  return {
    content: migrateContent(content as JSONContent, manifest.version),
    meta: {
      // Be forgiving about a hand-edited or older meta.json: fill gaps.
      title: typeof meta.title === "string" ? meta.title : fallback.title,
      stall: typeof meta.stall === "string" ? meta.stall : "",
      created: typeof meta.created === "string" ? meta.created : fallback.created,
      modified: typeof meta.modified === "string" ? meta.modified : fallback.modified,
      tags: Array.isArray(meta.tags) ? meta.tags.filter((t): t is string => typeof t === "string") : [],
    },
    extras,
  };
}
