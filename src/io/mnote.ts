// The .mnote file format (docs/ARCHITECTURE.md, D-003).
//
// A .mnote file is a zip holding plain JSON, so it stays readable and easy to
// debug:
//
//   manifest.json   { format: "mnote", version, app }
//   content.json    the TipTap document
//   meta.json       { title, notebook, created, modified, tags }
//   thumbnail.png   (optional) first page, for the Start Center
//   assets/...      (optional) images
//
// This file only turns a note into bytes and back. Where the bytes are kept
// (dialogs, folders) is src/io/files.ts, so everything here can be unit-tested
// without a window.
import type { JSONContent } from "@tiptap/core";
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from "fflate";

/** The version this build writes. Bump it when the content shape changes, and add a migration. */
export const MNOTE_VERSION = 1;

export interface MnoteMeta {
  title: string;
  notebook: string;
  /** ISO 8601 date-times. */
  created: string;
  modified: string;
  tags: string[];
}

export interface Mnote {
  content: JSONContent;
  meta: MnoteMeta;
  /**
   * Every other file in the zip (thumbnail.png, assets/…), kept as bytes so
   * that opening and re-saving a note never throws away something we don't
   * look at yet.
   */
  extras: Record<string, Uint8Array>;
}

export type MnoteErrorCode =
  | "not-a-zip"
  | "missing-file"
  | "bad-json"
  | "wrong-format"
  | "newer-version";

/** A file we can't open, with a code the UI can turn into a plain message. */
export class MnoteError extends Error {
  readonly code: MnoteErrorCode;
  constructor(code: MnoteErrorCode, message: string) {
    super(message);
    this.name = "MnoteError";
    this.code = code;
  }
}

/** Upgrades the document from version N to N+1. Empty until the format first changes. */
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
  to: number = MNOTE_VERSION,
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
export function newMeta(title = "Untitled", notebook = "", now: Date = new Date()): MnoteMeta {
  const stamp = now.toISOString();
  return { title, notebook, created: stamp, modified: stamp, tags: [] };
}

/** Turn a note into the bytes of a .mnote file. `app` is e.g. "noted 0.1.0". */
export function writeMnote(note: Mnote, app: string): Uint8Array {
  const json = (value: unknown) => strToU8(JSON.stringify(value, null, 2));
  const files: Zippable = {
    ...note.extras,
    "manifest.json": json({ format: "mnote", version: MNOTE_VERSION, app }),
    "content.json": json(note.content),
    "meta.json": json(note.meta),
  };
  return zipSync(files);
}

function parseJson(name: string, bytes: Uint8Array): unknown {
  try {
    return JSON.parse(strFromU8(bytes));
  } catch {
    throw new MnoteError("bad-json", `${name} isn't valid JSON.`);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Read the bytes of a .mnote file. Throws MnoteError if it isn't one we can open. */
export function readMnote(bytes: Uint8Array): Mnote {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new MnoteError("not-a-zip", "This file isn't a noted note (it isn't a zip file).");
  }
  for (const name of REQUIRED) {
    if (!files[name]) throw new MnoteError("missing-file", `This note is missing ${name}.`);
  }

  const manifest = parseJson("manifest.json", files["manifest.json"]);
  if (!isObject(manifest) || manifest.format !== "mnote" || typeof manifest.version !== "number") {
    throw new MnoteError("wrong-format", "This file isn't a noted note.");
  }
  if (manifest.version > MNOTE_VERSION) {
    throw new MnoteError(
      "newer-version",
      "This note was made by a newer version of noted. Update noted to open it.",
    );
  }

  const content = parseJson("content.json", files["content.json"]);
  if (!isObject(content) || content.type !== "doc") {
    throw new MnoteError("bad-json", "content.json isn't a noted document.");
  }
  const meta = parseJson("meta.json", files["meta.json"]);
  if (!isObject(meta)) throw new MnoteError("bad-json", "meta.json isn't valid.");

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
      notebook: typeof meta.notebook === "string" ? meta.notebook : "",
      created: typeof meta.created === "string" ? meta.created : fallback.created,
      modified: typeof meta.modified === "string" ? meta.modified : fallback.modified,
      tags: Array.isArray(meta.tags) ? meta.tags.filter((t): t is string => typeof t === "string") : [],
    },
    extras,
  };
}
