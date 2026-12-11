import type { JSONContent } from "@tiptap/core";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  MNOTE_VERSION,
  MnoteError,
  migrateContent,
  newMeta,
  readMnote,
  writeMnote,
  type Mnote,
} from "./mnote";

// A small note with every kind of node noted has so far, math included.
const content: JSONContent = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Kepler’s third law" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "For a mass " },
        { type: "inlineMath", attrs: { latex: "M" } },
        { type: "text", text: " the period is" },
      ],
    },
    { type: "displayMath", attrs: { latex: "T^2=\\frac{4\\pi^2}{GM}a^3", numbered: false } },
    {
      type: "paragraph",
      content: [{ type: "text", text: "bold", marks: [{ type: "bold" }] }],
    },
  ],
};

const meta = newMeta("Orbital Mechanics", "Astronomy", new Date("2026-12-11T10:00:00Z"));
const note: Mnote = { content, meta, extras: {} };

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof MnoteError ? e.code : "other";
  }
  return undefined;
}

describe("writeMnote / readMnote", () => {
  it("brings back the same document, math included", () => {
    const back = readMnote(writeMnote(note, "noted 0.1.0"));
    expect(back.content).toEqual(content);
    expect(back.meta).toEqual(meta);
  });

  it("keeps LaTeX with backslashes and braces exactly", () => {
    const back = readMnote(writeMnote(note, "noted 0.1.0"));
    const display = back.content.content?.[2];
    expect(display?.attrs?.latex).toBe("T^2=\\frac{4\\pi^2}{GM}a^3");
  });

  it("writes the version and app name in the manifest, and the three JSON files", () => {
    const files = unzipSync(writeMnote(note, "noted 0.1.0"));
    expect(Object.keys(files).sort()).toEqual(["content.json", "manifest.json", "meta.json"]);
    expect(JSON.parse(strFromU8(files["manifest.json"]))).toEqual({
      format: "mnote",
      version: MNOTE_VERSION,
      app: "noted 0.1.0",
    });
  });

  it("keeps files it doesn't look at, such as the thumbnail and assets", () => {
    const withExtras: Mnote = {
      ...note,
      extras: { "thumbnail.png": new Uint8Array([137, 80, 78, 71]), "assets/a.png": new Uint8Array([1, 2, 3]) },
    };
    const back = readMnote(writeMnote(withExtras, "noted 0.1.0"));
    expect(Object.keys(back.extras).sort()).toEqual(["assets/a.png", "thumbnail.png"]);
    expect(Array.from(back.extras["assets/a.png"])).toEqual([1, 2, 3]);
  });
});

describe("files that can't be opened", () => {
  it("rejects bytes that aren't a zip", () => {
    expect(codeOf(() => readMnote(strToU8("hello")))).toBe("not-a-zip");
  });

  it("rejects a zip with a missing file", () => {
    const zip = zipSync({ "manifest.json": strToU8('{"format":"mnote","version":1}') });
    expect(codeOf(() => readMnote(zip))).toBe("missing-file");
  });

  it("rejects a zip that is some other format", () => {
    const zip = zipSync({
      "manifest.json": strToU8('{"format":"odt","version":1}'),
      "content.json": strToU8('{"type":"doc"}'),
      "meta.json": strToU8("{}"),
    });
    expect(codeOf(() => readMnote(zip))).toBe("wrong-format");
  });

  it("rejects a note made by a newer noted, instead of mangling it", () => {
    const zip = zipSync({
      "manifest.json": strToU8(`{"format":"mnote","version":${MNOTE_VERSION + 1}}`),
      "content.json": strToU8('{"type":"doc"}'),
      "meta.json": strToU8("{}"),
    });
    expect(codeOf(() => readMnote(zip))).toBe("newer-version");
  });

  it("rejects broken JSON", () => {
    const zip = zipSync({
      "manifest.json": strToU8('{"format":"mnote","version":1}'),
      "content.json": strToU8("{not json"),
      "meta.json": strToU8("{}"),
    });
    expect(codeOf(() => readMnote(zip))).toBe("bad-json");
  });

  it("fills in missing metadata instead of failing", () => {
    const zip = zipSync({
      "manifest.json": strToU8('{"format":"mnote","version":1}'),
      "content.json": strToU8('{"type":"doc","content":[]}'),
      "meta.json": strToU8("{}"),
    });
    const back = readMnote(zip);
    expect(back.meta.title).toBe("Untitled");
    expect(back.meta.tags).toEqual([]);
  });
});

describe("migrateContent", () => {
  const rename = (from: string, to: string) => (c: JSONContent): JSONContent => ({
    ...c,
    content: (c.content ?? []).map((n) => (n.type === from ? { ...n, type: to } : n)),
  });

  it("runs each step from the file's version up to the current one, in order", () => {
    const doc: JSONContent = { type: "doc", content: [{ type: "a" }] };
    const out = migrateContent(doc, 1, 3, { 1: rename("a", "b"), 2: rename("b", "c") });
    expect(out.content?.[0].type).toBe("c");
  });

  it("starts at the file's version, so older steps are skipped", () => {
    const doc: JSONContent = { type: "doc", content: [{ type: "a" }] };
    const out = migrateContent(doc, 2, 3, { 1: rename("a", "b"), 2: rename("b", "c") });
    expect(out.content?.[0].type).toBe("a");
  });

  it("passes content through when a version has no step", () => {
    const doc: JSONContent = { type: "doc", content: [{ type: "a" }] };
    expect(migrateContent(doc, 1, 3, {})).toEqual(doc);
  });
});
