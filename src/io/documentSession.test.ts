import type { JSONContent } from "@tiptap/core";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { DocumentSession, type EditorLike } from "./documentSession";
import type { FileBackend, UnsavedChoice } from "./files";
import { MNOTE_VERSION, readMnote, writeMnote, newMeta } from "./mnote";

const doc = (text: string): JSONContent => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

/** An editor and a disk made of plain variables. */
function setup(options: { unsaved?: UnsavedChoice } = {}) {
  const editor = { content: doc(""), loads: 0 };
  const editorLike: EditorLike = {
    getJSON: () => editor.content,
    loadContent: (c) => {
      editor.content = c;
      editor.loads++;
    },
  };
  const disk = new Map<string, Uint8Array>();
  const log = { dialogs: [] as string[], errors: [] as string[], asked: 0 };
  let nextOpen: string | null = null;
  let nextSave: string | null = null;
  let writeFails = false;
  let finishWrite: (() => void) | null = null; // set while a write is being held open
  let holdWrites = false;
  const files: FileBackend = {
    pickOpen: () => (log.dialogs.push("open"), Promise.resolve(nextOpen)),
    pickSave: (suggested) => (log.dialogs.push(`save:${suggested}`), Promise.resolve(nextSave)),
    read: (p) => (disk.has(p) ? Promise.resolve(disk.get(p)!) : Promise.reject(new Error("no such file"))),
    write: (p, b) => {
      if (writeFails) return Promise.reject(new Error("disk full"));
      if (!holdWrites) return (disk.set(p, b), Promise.resolve());
      return new Promise<void>((resolve) => {
        finishWrite = () => (disk.set(p, b), resolve());
      });
    },
    askUnsaved: () => (log.asked++, Promise.resolve(options.unsaved ?? "cancel")),
    showError: (m) => (log.errors.push(m), Promise.resolve()),
  };
  const clock = new Date("2026-12-11T12:00:00Z");
  const session = new DocumentSession(editorLike, files, "noted 0.1.0", () => clock);
  return {
    session,
    editor,
    disk,
    log,
    chooseOpen: (p: string | null) => (nextOpen = p),
    chooseSave: (p: string | null) => (nextSave = p),
    failWrites: () => (writeFails = true),
    holdWrites: () => (holdWrites = true),
    finishWrite: () => finishWrite?.(),
    type: (text: string) => {
      editor.content = doc(text);
      session.markChanged();
    },
  };
}

describe("a new session", () => {
  it("is Untitled and has no changes", () => {
    expect(setup().session.getSnapshot()).toEqual({ path: null, name: "Untitled", dirty: false });
  });

  it("is marked changed by an edit, and tells subscribers", () => {
    const t = setup();
    let calls = 0;
    t.session.subscribe(() => calls++);
    t.type("hello");
    expect(t.session.getSnapshot().dirty).toBe(true);
    expect(calls).toBe(1);
    t.type("hello!"); // already changed: nothing new to announce
    expect(calls).toBe(1);
  });
});

describe("Save and Save As", () => {
  it("an untitled note shows the Save dialog, writes the file, and takes its name", async () => {
    const t = setup();
    t.type("Kepler");
    t.chooseSave("/notes/Orbits.mnote");
    expect(await t.session.save()).toBe(true);
    expect(t.log.dialogs).toEqual(["save:Untitled"]);
    expect(t.session.getSnapshot()).toEqual({ path: "/notes/Orbits.mnote", name: "Orbits", dirty: false });
    const saved = readMnote(t.disk.get("/notes/Orbits.mnote")!);
    expect(saved.content).toEqual(doc("Kepler"));
    expect(saved.meta.title).toBe("Orbits");
    expect(saved.meta.modified).toBe("2026-12-11T12:00:00.000Z");
  });

  it("a second Save goes to the same file with no dialog", async () => {
    const t = setup();
    t.type("one");
    t.chooseSave("/notes/a.mnote");
    await t.session.save();
    t.type("two");
    await t.session.save();
    expect(t.log.dialogs).toEqual(["save:Untitled"]);
    expect(readMnote(t.disk.get("/notes/a.mnote")!).content).toEqual(doc("two"));
  });

  it("cancelling the Save dialog saves nothing and leaves the changes", async () => {
    const t = setup();
    t.type("x");
    t.chooseSave(null);
    expect(await t.session.save()).toBe(false);
    expect(t.disk.size).toBe(0);
    expect(t.session.getSnapshot().dirty).toBe(true);
  });

  it("Save As always asks, suggests the current name, and then moves to the new file", async () => {
    const t = setup();
    t.type("x");
    t.chooseSave("/notes/a.mnote");
    await t.session.save();
    t.chooseSave("/notes/b.mnote");
    await t.session.saveAs();
    expect(t.log.dialogs).toEqual(["save:Untitled", "save:a"]);
    expect(t.session.getSnapshot().path).toBe("/notes/b.mnote");
    expect([...t.disk.keys()].sort()).toEqual(["/notes/a.mnote", "/notes/b.mnote"]);
  });

  it("a failed write is reported, and the note stays changed", async () => {
    const t = setup();
    t.type("x");
    t.chooseSave("/notes/a.mnote");
    t.failWrites();
    expect(await t.session.save()).toBe(false);
    expect(t.log.errors[0]).toContain("Couldn’t save “a”");
    expect(t.log.errors[0]).toContain("disk full");
    expect(t.session.getSnapshot().dirty).toBe(true);
  });

  it("typing while the file is being written keeps the note marked changed", async () => {
    const t = setup();
    t.type("x");
    t.chooseSave("/notes/a.mnote");
    t.holdWrites();
    const saving = t.session.save();
    await new Promise((r) => setTimeout(r)); // the write has started and is waiting
    t.type("xy"); // an edit lands before the write finishes
    t.finishWrite();
    await saving;
    expect(t.session.getSnapshot().dirty).toBe(true);
  });
});

describe("Open", () => {
  const stored = (text: string) => writeMnote({ content: doc(text), meta: newMeta("Old"), extras: { "assets/a.png": new Uint8Array([1]) } }, "noted 0.1.0");

  it("loads the file's content, takes its name, and starts with no changes", async () => {
    const t = setup();
    t.disk.set("/notes/old.mnote", stored("from disk"));
    t.chooseOpen("/notes/old.mnote");
    expect(await t.session.open()).toBe(true);
    expect(t.editor.content).toEqual(doc("from disk"));
    expect(t.session.getSnapshot()).toEqual({ path: "/notes/old.mnote", name: "old", dirty: false });
  });

  it("keeps files it doesn't look at when the note is saved again", async () => {
    const t = setup();
    t.disk.set("/notes/old.mnote", stored("a"));
    t.chooseOpen("/notes/old.mnote");
    await t.session.open();
    await t.session.save();
    expect(readMnote(t.disk.get("/notes/old.mnote")!).extras["assets/a.png"]).toEqual(new Uint8Array([1]));
  });

  it("cancelling the dialog changes nothing", async () => {
    const t = setup();
    t.chooseOpen(null);
    expect(await t.session.open()).toBe(false);
    expect(t.editor.loads).toBe(0);
    expect(t.log.errors).toEqual([]);
  });

  it("a file that isn't a note shows a plain error and keeps the open note", async () => {
    const t = setup();
    t.disk.set("/notes/junk.mnote", new Uint8Array([1, 2, 3]));
    t.chooseOpen("/notes/junk.mnote");
    expect(await t.session.open()).toBe(false);
    expect(t.log.errors[0]).toContain("Couldn’t open “junk”");
    expect(t.editor.loads).toBe(0);
    expect(t.session.getSnapshot().path).toBeNull();
  });

  it("a note from a newer noted says so, and nothing is replaced", async () => {
    const t = setup();
    t.disk.set(
      "/notes/future.mnote",
      zipSync({
        "manifest.json": strToU8(`{"format":"mnote","version":${MNOTE_VERSION + 1}}`),
        "content.json": strToU8('{"type":"doc"}'),
        "meta.json": strToU8("{}"),
      }),
    );
    t.chooseOpen("/notes/future.mnote");
    expect(await t.session.open()).toBe(false);
    expect(t.log.errors[0]).toContain("newer version of noted");
    expect(t.editor.loads).toBe(0);
  });
});

describe("unsaved changes", () => {
  it("New on a note with no changes just starts a blank note, without asking", async () => {
    const t = setup();
    expect(await t.session.newNote()).toBe(true);
    expect(t.log.asked).toBe(0);
    expect(t.editor.loads).toBe(1);
  });

  it("Cancel keeps the note and the changes", async () => {
    const t = setup({ unsaved: "cancel" });
    t.type("precious");
    expect(await t.session.newNote()).toBe(false);
    expect(t.editor.content).toEqual(doc("precious"));
    expect(t.session.getSnapshot().dirty).toBe(true);
  });

  it("Don't Save throws the changes away and goes on", async () => {
    const t = setup({ unsaved: "discard" });
    t.type("scrap");
    expect(await t.session.newNote()).toBe(true);
    expect(t.disk.size).toBe(0);
    expect(t.session.getSnapshot()).toEqual({ path: null, name: "Untitled", dirty: false });
  });

  it("Save writes the note first, then goes on", async () => {
    const t = setup({ unsaved: "save" });
    t.type("keep");
    t.chooseSave("/notes/keep.mnote");
    expect(await t.session.newNote()).toBe(true);
    expect(readMnote(t.disk.get("/notes/keep.mnote")!).content).toEqual(doc("keep"));
  });

  it("Save, then cancelling the Save dialog, stays on the note", async () => {
    const t = setup({ unsaved: "save" });
    t.type("keep");
    t.chooseSave(null);
    expect(await t.session.newNote()).toBe(false);
    expect(t.editor.content).toEqual(doc("keep"));
  });

  it("closing the window uses the same question", async () => {
    const t = setup({ unsaved: "cancel" });
    expect(await t.session.confirmDiscard()).toBe(true); // nothing changed
    t.type("x");
    expect(await t.session.confirmDiscard()).toBe(false);
  });
});
