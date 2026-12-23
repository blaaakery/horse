// The ways a note could be lost, one test each (see the top of documentSession.ts).
import type { JSONContent } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DocumentSession, type EditorLike } from "./documentSession";
import type { FileBackend } from "./files";
import { newMeta, readHorseNote, writeHorseNote } from "./horseNote";

const doc = (text: string): JSONContent => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const note = (text: string): Uint8Array => writeHorseNote({ content: doc(text), meta: newMeta(), extras: {} }, "horse 0.1.0");

function setup() {
  const disk = new Map<string, Uint8Array>();
  const errors: string[] = [];
  const held: (() => void)[] = [];
  let holdReads = false;
  let holdWrites = false;
  let nextSave: string | null = null;
  const gate = <T>(hold: boolean, run: () => T): Promise<T> =>
    hold ? new Promise<T>((resolve) => held.push(() => resolve(run()))) : Promise.resolve().then(run);
  const editor = { content: doc(""), pending: null as string | null, opened: [] as string[], left: [] as string[], broken: false };
  const editorLike: EditorLike = {
    getJSON: () => editor.content,
    loadContent: (c) => {
      if (editor.broken) throw new Error("This note has something this horse can’t show.");
      editor.content = c;
    },
    flush: () => {
      if (editor.pending === null) return;
      type(editor.pending);
      editor.pending = null;
    },
    leaving: (p) => editor.left.push(p),
    opened: (p) => editor.opened.push(p),
  };
  const files = {
    canAutosave: true,
    newDraftPath: () => Promise.resolve("/horse/Untitled.horse"),
    remove: (p: string) => (disk.delete(p), Promise.resolve()),
    exists: (p: string) => Promise.resolve(disk.has(p)),
    read: (p: string) =>
      gate(holdReads, () => {
        const bytes = disk.get(p);
        if (!bytes) throw new Error("no such file");
        return bytes;
      }),
    write: (p: string, b: Uint8Array) => gate(holdWrites, () => void disk.set(p, b)),
    saveKeptCopy: (p: string, b: Uint8Array) => {
      const copy = p.replace(/\.horse$/, " (kept copy).horse");
      disk.set(copy, b);
      return Promise.resolve(copy);
    },
    pickSave: () => Promise.resolve(nextSave),
    pickOpen: () => Promise.resolve(null),
    askUnsaved: () => Promise.resolve("cancel" as const),
    showError: (m: string) => (errors.push(m), Promise.resolve()),
  } as unknown as FileBackend;
  const session = new DocumentSession(editorLike, files, "horse 0.1.0");
  const type = (text: string) => {
    editor.content = doc(text);
    session.markChanged();
  };
  return {
    session,
    editor,
    disk,
    errors,
    type,
    text: (p: string) => readHorseNote(disk.get(p)!).content.content?.[0].content?.[0].text,
    holdReads: (on: boolean) => (holdReads = on),
    holdWrites: (on: boolean) => (holdWrites = on),
    /** Let the oldest held read or write finish. */
    release: async () => {
      await vi.waitFor(() => expect(held.length).toBeGreaterThan(0));
      held.shift()!();
      await vi.advanceTimersByTimeAsync(0);
    },
    chooseSave: (p: string) => (nextSave = p),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("file safety", () => {
  it("saves what was typed while the last save was still being written, before leaving", async () => {
    const t = setup();
    t.disk.set("/a.horse", note("a"));
    await t.session.open("/a.horse");
    t.type("one");
    t.holdWrites(true);
    await vi.advanceTimersByTimeAsync(2000); // autosave of "one" starts
    t.type("one two");
    t.holdWrites(false);
    const leaving = t.session.confirmDiscard();
    await t.release();
    expect(await leaving).toBe(true);
    expect(t.text("/a.horse")).toBe("one two");
  });

  it("never lets an autosave in flight drag the next note back onto the old file", async () => {
    const t = setup();
    t.disk.set("/a.horse", note("a"));
    await t.session.open("/a.horse");
    t.type("edited a");
    t.holdWrites(true);
    await vi.advanceTimersByTimeAsync(2000);
    t.holdWrites(false);
    const next = t.session.newNote();
    await t.release();
    await next;
    expect(t.session.getSnapshot().path).toBeNull();
    expect(t.text("/a.horse")).toBe("edited a");
  });

  it("keeps two saves in order", async () => {
    const t = setup();
    t.disk.set("/a.horse", note("a"));
    await t.session.open("/a.horse");
    t.type("first");
    t.holdWrites(true);
    const one = t.session.save();
    await vi.advanceTimersByTimeAsync(0); // "first" is now being written
    t.type("second");
    t.holdWrites(false);
    const two = t.session.save();
    await t.release();
    await Promise.all([one, two]);
    expect(t.text("/a.horse")).toBe("second");
    expect(t.session.getSnapshot().dirty).toBe(false);
    expect(t.disk.size).toBe(1); // our own earlier write isn't "someone else"
  });

  it("saves what was typed while another note was being read", async () => {
    const t = setup();
    t.disk.set("/a.horse", note("a"));
    t.disk.set("/b.horse", note("b"));
    await t.session.open("/a.horse");
    t.holdReads(true);
    const opening = t.session.open("/b.horse");
    await vi.advanceTimersByTimeAsync(0);
    t.type("late typing");
    t.holdReads(false);
    await t.release();
    expect(await opening).toBe(true);
    expect(t.text("/a.horse")).toBe("late typing");
    expect(t.editor.content).toEqual(doc("b"));
  });

  it("includes a formula still being typed when you quit", async () => {
    const t = setup();
    t.disk.set("/a.horse", note("a"));
    await t.session.open("/a.horse");
    t.editor.pending = "x^2";
    expect(await t.session.confirmDiscard()).toBe(true);
    expect(t.text("/a.horse")).toBe("x^2");
  });

  it("keeps both versions when the file was changed somewhere else", async () => {
    const t = setup();
    t.disk.set("/a.horse", note("a"));
    await t.session.open("/a.horse");
    t.disk.set("/a.horse", note("from the other Mac"));
    t.type("mine");
    await vi.advanceTimersByTimeAsync(2000);
    expect(t.text("/a.horse")).toBe("from the other Mac");
    expect(t.text("/a (kept copy).horse")).toBe("mine");
    expect(t.session.getSnapshot()).toMatchObject({ path: "/a (kept copy).horse", name: "a (kept copy)", dirty: false });
    expect(t.session.getSnapshot().notice).toContain("kept copy");
    t.session.dismissNotice();
    expect(t.session.getSnapshot().notice).toBeUndefined();
    // Carrying on edits the copy, without making more copies.
    t.type("mine, more");
    await vi.advanceTimersByTimeAsync(2000);
    expect(t.text("/a (kept copy).horse")).toBe("mine, more");
    expect(t.disk.size).toBe(2);
  });

  it("writes the file again if it was deleted underneath us", async () => {
    const t = setup();
    t.disk.set("/a.horse", note("a"));
    await t.session.open("/a.horse");
    t.disk.delete("/a.horse");
    t.type("still here");
    await vi.advanceTimersByTimeAsync(2000);
    expect(t.text("/a.horse")).toBe("still here");
  });

  it("reloads a clean note that changed elsewhere, but not one you've typed in", async () => {
    const t = setup();
    t.disk.set("/a.horse", note("a"));
    await t.session.open("/a.horse");
    t.disk.set("/a.horse", note("newer"));
    await t.session.refresh();
    expect(t.editor.content).toEqual(doc("newer"));
    t.type("typing");
    t.disk.set("/a.horse", note("newest"));
    await t.session.refresh();
    expect(t.editor.content).toEqual(doc("typing"));
  });

  it("leaves the open note alone when a file holds something the editor can't show", async () => {
    const t = setup();
    t.disk.set("/a.horse", note("a"));
    t.disk.set("/odd.horse", note("odd"));
    await t.session.open("/a.horse");
    t.editor.broken = true;
    expect(await t.session.open("/odd.horse")).toBe(false);
    expect(t.session.getSnapshot().path).toBe("/a.horse");
    expect(t.errors[0]).toContain("Couldn’t open “odd”");
  });

  it("doesn't delete an empty draft you're opening again", async () => {
    const t = setup();
    t.type("");
    await vi.advanceTimersByTimeAsync(2000);
    expect(await t.session.open("/horse/Untitled.horse")).toBe(true);
    expect(t.disk.has("/horse/Untitled.horse")).toBe(true);
  });

  it("tells the editor where you were, and puts you back", async () => {
    const t = setup();
    t.disk.set("/a.horse", note("a"));
    t.disk.set("/b.horse", note("b"));
    await t.session.open("/a.horse");
    await t.session.open("/b.horse");
    expect(t.editor.left).toEqual(["/a.horse"]);
    expect(t.editor.opened).toEqual(["/a.horse", "/b.horse"]);
  });

  it("Save As onto another file writes there, not to a kept copy", async () => {
    const t = setup();
    t.disk.set("/a.horse", note("a"));
    t.disk.set("/b.horse", note("b"));
    await t.session.open("/a.horse");
    t.type("moved");
    t.chooseSave("/b.horse");
    expect(await t.session.saveAs()).toBe(true);
    expect(t.text("/b.horse")).toBe("moved");
  });
});
