import type { JSONContent } from "@tiptap/core";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DocumentSession, type EditorLike } from "./documentSession";
import type { FileBackend, UnsavedChoice } from "./files";
import { NOTE_VERSION, readHorseNote, writeHorseNote, newMeta } from "./horseNote";

const doc = (text: string): JSONContent => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

/** An editor and a disk made of plain variables. */
function setup(options: { unsaved?: UnsavedChoice; autosave?: boolean } = {}) {
  const editor = { content: doc(""), loads: 0 };
  const editorLike: EditorLike = {
    getJSON: () => editor.content,
    loadContent: (c) => {
      editor.content = c;
      editor.loads++;
    },
  };
  const disk = new Map<string, Uint8Array>();
  const log = { dialogs: [] as string[], errors: [] as string[], asked: 0, removed: [] as string[], pdfs: [] as string[] };
  let nextOpen: string | null = null;
  let nextSave: string | null = null;
  let nextPdf: string | null = null;
  let pdfFails = false;
  let writeFails = false;
  let finishWrite: (() => void) | null = null; // set while a write is being held open
  let holdWrites = false;
  const files: FileBackend = {
    canAutosave: options.autosave ?? false,
    newDraftPath: (stall = "") => {
      let n = 1;
      const pathFor = (k: number) => `/${stall === "" ? "Notes" : stall}/${k === 1 ? "Untitled" : `Untitled ${k}`}.horse`;
      while (disk.has(pathFor(n))) n++;
      return Promise.resolve(pathFor(n));
    },
    remove: (p) => (log.removed.push(p), disk.delete(p), Promise.resolve()),
    trash: (p) => (disk.delete(p), Promise.resolve()),
    saveKeptCopy: (p, b) => {
      const copy = p.replace(/\.horse$/, " (kept copy).horse");
      disk.set(copy, b);
      return Promise.resolve(copy);
    },
    modified: () => Promise.resolve(0),
    exists: (p) => Promise.resolve(disk.has(p)),
    loadRecent: () => Promise.resolve(null),
    saveRecent: () => Promise.resolve(),
    listStalls: () => Promise.resolve([]),
    listNotes: () => Promise.resolve([]),
    createStall: () => Promise.resolve(),
    listLooseNotes: () => Promise.resolve([]),
    moveNote: (p: string) => Promise.resolve(p),
    renameStall: () => Promise.resolve(),
    removeStall: () => Promise.resolve(),
    renameNote: (p: string) => Promise.resolve(p),
    confirm: () => Promise.resolve(true),
    pickSaveFile: (suggested: string, ext: string) => (log.dialogs.push(`${ext}:${suggested}`), Promise.resolve(`/out/${suggested}.${ext}`)),
    writeText: (p: string, text: string) => (disk.set(p, new TextEncoder().encode(text)), Promise.resolve()),
    pickSavePdf: (suggested) => (log.dialogs.push(`pdf:${suggested}`), Promise.resolve(nextPdf)),
    exportPdf: (p) => (pdfFails ? Promise.reject(new Error("no room")) : (log.pdfs.push(p), Promise.resolve())),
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
  const recent = { added: [] as string[], removed: [] as string[] };
  const session = new DocumentSession(editorLike, files, "horse 0.1.0", () => clock, 2000, {
    add: (p) => void recent.added.push(p),
    remove: (p) => void recent.removed.push(p),
  });
  return {
    session,
    recent,
    editor,
    disk,
    log,
    chooseOpen: (p: string | null) => (nextOpen = p),
    chooseSave: (p: string | null) => (nextSave = p),
    choosePdf: (p: string | null) => (nextPdf = p),
    failPdf: () => (pdfFails = true),
    failWrites: () => (writeFails = true),
    holdWrites: () => (holdWrites = true),
    finishWrite: () => finishWrite?.(),
    type: (text: string) => {
      editor.content = doc(text);
      session.markChanged();
    },
    /** Delete everything: the editor's empty note has a paragraph with no content at all. */
    clear: () => {
      editor.content = { type: "doc", content: [{ type: "paragraph" }] };
      session.markChanged();
    },
  };
}

describe("a new session", () => {
  it("is Untitled and has no changes", () => {
    expect(setup().session.getSnapshot()).toEqual({ path: null, name: "Untitled", dirty: false, draft: false });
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

describe("Export as LaTeX", () => {
  it("asks where, suggesting the note's name, and writes a .tex document with the text", async () => {
    const t = setup();
    t.type("Kepler's laws");
    expect(await t.session.exportLatex()).toBe(true);
    expect(t.log.dialogs).toEqual(["tex:Untitled"]);
    const tex = new TextDecoder().decode(t.disk.get("/out/Untitled.tex"));
    expect(tex).toContain("\\begin{document}");
    expect(tex).toContain("Kepler's laws");
  });
});

describe("Export as Word and Markdown", () => {
  it("writes a .docx (a zip) and a .md, named after the note", async () => {
    const t = setup();
    t.type("Kepler's laws");
    expect(await t.session.exportDocx()).toBe(true);
    expect(await t.session.exportMarkdown()).toBe(true);
    expect(t.log.dialogs).toEqual(["docx:Untitled", "md:Untitled"]);
    expect(strFromU8(unzipSync(t.disk.get("/out/Untitled.docx")!)["word/document.xml"])).toContain("Kepler's laws");
    expect(strFromU8(t.disk.get("/out/Untitled.md")!)).toBe("Kepler's laws\n");
    // Exporting is not saving.
    expect(t.session.getSnapshot()).toMatchObject({ path: null, dirty: true });
  });

  it("says what to do when the file can't be written", async () => {
    const t = setup();
    t.type("x");
    t.failWrites();
    expect(await t.session.exportDocx()).toBe(false);
    expect(t.log.errors[0]).toContain("Couldn’t export “Untitled” as a Word document");
    expect(t.log.errors[0]).toContain("disk full");
  });
});

describe("Save and Save As", () => {
  it("an untitled note shows the Save dialog, writes the file, and takes its name", async () => {
    const t = setup();
    t.type("Kepler");
    t.chooseSave("/notes/Orbits.horse");
    expect(await t.session.save()).toBe(true);
    expect(t.log.dialogs).toEqual(["save:Untitled"]);
    expect(t.session.getSnapshot()).toEqual({ path: "/notes/Orbits.horse", name: "Orbits", dirty: false, draft: false });
    const saved = readHorseNote(t.disk.get("/notes/Orbits.horse")!);
    expect(saved.content).toEqual(doc("Kepler"));
    expect(saved.meta.title).toBe("Orbits");
    expect(saved.meta.modified).toBe("2026-12-11T12:00:00.000Z");
  });

  it("a second Save goes to the same file with no dialog", async () => {
    const t = setup();
    t.type("one");
    t.chooseSave("/notes/a.horse");
    await t.session.save();
    t.type("two");
    await t.session.save();
    expect(t.log.dialogs).toEqual(["save:Untitled"]);
    expect(readHorseNote(t.disk.get("/notes/a.horse")!).content).toEqual(doc("two"));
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
    t.chooseSave("/notes/a.horse");
    await t.session.save();
    t.chooseSave("/notes/b.horse");
    await t.session.saveAs();
    expect(t.log.dialogs).toEqual(["save:Untitled", "save:a"]);
    expect(t.session.getSnapshot().path).toBe("/notes/b.horse");
    expect([...t.disk.keys()].sort()).toEqual(["/notes/a.horse", "/notes/b.horse"]);
  });

  it("a failed write is reported, and the note stays changed", async () => {
    const t = setup();
    t.type("x");
    t.chooseSave("/notes/a.horse");
    t.failWrites();
    expect(await t.session.save()).toBe(false);
    expect(t.log.errors[0]).toContain("Couldn’t save “a”");
    expect(t.log.errors[0]).toContain("disk full");
    expect(t.session.getSnapshot().dirty).toBe(true);
  });

  it("typing while the file is being written keeps the note marked changed", async () => {
    const t = setup();
    t.type("x");
    t.chooseSave("/notes/a.horse");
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
  const stored = (text: string) => writeHorseNote({ content: doc(text), meta: newMeta("Old"), extras: { "assets/a.png": new Uint8Array([1]) } }, "horse 0.1.0");

  it("loads the file's content, takes its name, and starts with no changes", async () => {
    const t = setup();
    t.disk.set("/notes/old.horse", stored("from disk"));
    t.chooseOpen("/notes/old.horse");
    expect(await t.session.open()).toBe(true);
    expect(t.editor.content).toEqual(doc("from disk"));
    expect(t.session.getSnapshot()).toEqual({ path: "/notes/old.horse", name: "old", dirty: false, draft: false });
  });

  it("keeps files it doesn't look at when the note is saved again", async () => {
    const t = setup();
    t.disk.set("/notes/old.horse", stored("a"));
    t.chooseOpen("/notes/old.horse");
    await t.session.open();
    await t.session.save();
    expect(readHorseNote(t.disk.get("/notes/old.horse")!).extras["assets/a.png"]).toEqual(new Uint8Array([1]));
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
    t.disk.set("/notes/junk.horse", new Uint8Array([1, 2, 3]));
    t.chooseOpen("/notes/junk.horse");
    expect(await t.session.open()).toBe(false);
    expect(t.log.errors[0]).toContain("Couldn’t open “junk”");
    expect(t.editor.loads).toBe(0);
    expect(t.session.getSnapshot().path).toBeNull();
  });

  it("a note from a newer horse says so, and nothing is replaced", async () => {
    const t = setup();
    t.disk.set(
      "/notes/future.horse",
      zipSync({
        "manifest.json": strToU8(`{"format":"horse","version":${NOTE_VERSION + 1}}`),
        "content.json": strToU8('{"type":"doc"}'),
        "meta.json": strToU8("{}"),
      }),
    );
    t.chooseOpen("/notes/future.horse");
    expect(await t.session.open()).toBe(false);
    expect(t.log.errors[0]).toContain("newer version of horse");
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
    expect(t.session.getSnapshot()).toEqual({ path: null, name: "Untitled", dirty: false, draft: false });
  });

  it("Save writes the note first, then goes on", async () => {
    const t = setup({ unsaved: "save" });
    t.type("keep");
    t.chooseSave("/notes/keep.horse");
    expect(await t.session.newNote()).toBe(true);
    expect(readHorseNote(t.disk.get("/notes/keep.horse")!).content).toEqual(doc("keep"));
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

describe("autosave", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it("New in a stall makes the draft in that stall, and the stall is in its metadata", async () => {
    const t = setup({ autosave: true });
    await t.session.newNote("Astronomy");
    t.type("hello");
    await wait(2000);
    expect([...t.disk.keys()]).toEqual(["/Astronomy/Untitled.horse"]);
    expect(readHorseNote(t.disk.get("/Astronomy/Untitled.horse")!).meta.stall).toBe("Astronomy");
  });

  it("does nothing where quiet saving isn't possible (the plain browser)", async () => {
    const t = setup({ autosave: false });
    t.type("hello");
    await wait(10_000);
    expect(t.disk.size).toBe(0);
    expect(t.session.getSnapshot().dirty).toBe(true);
  });

  it("an untitled note becomes a loose draft, 2 seconds after the last edit", async () => {
    const t = setup({ autosave: true });
    t.type("hello");
    await wait(1999);
    expect(t.disk.size).toBe(0); // not yet
    await wait(1);
    expect([...t.disk.keys()]).toEqual(["/Notes/Untitled.horse"]);
    expect(t.session.getSnapshot()).toEqual({ path: "/Notes/Untitled.horse", name: "Untitled", dirty: false, draft: true });
    const saved = readHorseNote(t.disk.get("/Notes/Untitled.horse")!);
    expect(saved.content).toEqual(doc("hello"));
    expect(saved.meta.stall).toBe("");
    expect(t.log.dialogs).toEqual([]); // no dialog, ever
  });

  it("neither drafts nor background saves go on the recent list", async () => {
    const t = setup({ autosave: true });
    t.type("hello");
    await wait(2000); // draft written
    t.chooseSave("/notes/Real.horse");
    await t.session.save(); // you saved it yourself: this one counts
    t.type("hello again");
    await wait(2000); // quiet save of Real.horse
    expect(t.recent.added).toEqual(["/notes/Real.horse"]);
  });

  it("keeps waiting while you keep typing", async () => {
    const t = setup({ autosave: true });
    for (let i = 0; i < 5; i++) {
      t.type("x".repeat(i + 1));
      await wait(1000);
    }
    expect(t.disk.size).toBe(0); // 5 seconds of typing, never a 2-second pause
    await wait(1000);
    expect(readHorseNote(t.disk.get("/Notes/Untitled.horse")!).content).toEqual(doc("xxxxx"));
  });

  it("a note with a file is saved to that same file, quietly", async () => {
    const t = setup({ autosave: true });
    t.disk.set("/mine/old.horse", writeHorseNote({ content: doc("before"), meta: newMeta("old"), extras: {} }, "horse"));
    t.chooseOpen("/mine/old.horse");
    await t.session.open();
    t.type("after");
    await wait(2000);
    expect(readHorseNote(t.disk.get("/mine/old.horse")!).content).toEqual(doc("after"));
    expect(t.session.getSnapshot()).toEqual({ path: "/mine/old.horse", name: "old", dirty: false, draft: false });
    expect(t.log.dialogs).toEqual(["open"]);
  });

  it("a second untitled note gets the next free name", async () => {
    const t = setup({ autosave: true });
    t.type("one");
    await wait(2000);
    await t.session.newNote();
    t.type("two");
    await wait(2000);
    expect([...t.disk.keys()].sort()).toEqual(["/Notes/Untitled 2.horse", "/Notes/Untitled.horse"]);
  });

  it("Cmd+S on a draft still shows the Save dialog, then the draft file is removed", async () => {
    const t = setup({ autosave: true });
    t.type("notes");
    await wait(2000);
    t.chooseSave("/mine/Orbits.horse");
    expect(await t.session.save()).toBe(true);
    expect(t.log.dialogs).toEqual(["save:Untitled"]);
    expect([...t.disk.keys()]).toEqual(["/mine/Orbits.horse"]);
    expect(t.log.removed).toEqual(["/Notes/Untitled.horse"]);
    expect(t.session.getSnapshot()).toEqual({ path: "/mine/Orbits.horse", name: "Orbits", dirty: false, draft: false });
  });

  it("cancelling that Save dialog keeps the draft", async () => {
    const t = setup({ autosave: true });
    t.type("notes");
    await wait(2000);
    t.chooseSave(null);
    expect(await t.session.save()).toBe(false);
    expect(t.disk.has("/Notes/Untitled.horse")).toBe(true);
    expect(t.session.getSnapshot().draft).toBe(true);
  });

  it("leaving a note with unsaved changes saves it quietly and doesn't ask", async () => {
    const t = setup({ autosave: true });
    t.type("typed a moment ago"); // the 2-second timer hasn't fired
    expect(await t.session.newNote()).toBe(true);
    expect(t.log.asked).toBe(0);
    expect(readHorseNote(t.disk.get("/Notes/Untitled.horse")!).content).toEqual(doc("typed a moment ago"));
  });

  it("an empty draft is removed when you leave it", async () => {
    const t = setup({ autosave: true });
    t.type("x");
    await wait(2000);
    t.clear(); // typed it all away again
    await wait(2000);
    await t.session.newNote();
    expect(t.log.removed).toEqual(["/Notes/Untitled.horse"]);
    expect(t.disk.size).toBe(0);
  });

  it("a draft with something in it is kept when you leave it", async () => {
    const t = setup({ autosave: true });
    t.type("keep");
    await wait(2000);
    await t.session.newNote();
    expect(t.log.removed).toEqual([]);
    expect(t.disk.has("/Notes/Untitled.horse")).toBe(true);
  });

  it("if the background save fails, it says so once, and leaving asks the old question", async () => {
    const t = setup({ autosave: true, unsaved: "cancel" });
    t.failWrites();
    t.type("a");
    await wait(2000);
    t.type("ab");
    await wait(2000);
    expect(t.log.errors).toHaveLength(1);
    expect(t.session.getSnapshot().dirty).toBe(true);
    expect(await t.session.confirmDiscard()).toBe(false);
    expect(t.log.asked).toBe(1);
  });
});

describe("recent documents", () => {
  const noteBytes = (text: string) => writeHorseNote({ content: doc(text), meta: newMeta("n", "", new Date()), extras: {} }, "horse 0.1.0");

  it("a note you open is added", async () => {
    const t = setup();
    t.disk.set("/notes/a.horse", noteBytes("a"));
    t.chooseOpen("/notes/a.horse");
    await t.session.open();
    expect(t.recent.added).toEqual(["/notes/a.horse"]);
  });

  it("a note you save is added, under the name you chose", async () => {
    const t = setup();
    t.type("x");
    t.chooseSave("/notes/Orbits.horse");
    await t.session.save();
    expect(t.recent.added).toEqual(["/notes/Orbits.horse"]);
  });

  it("opening by path (from the Recent menu) skips the dialog", async () => {
    const t = setup();
    t.disk.set("/notes/b.horse", noteBytes("b"));
    expect(await t.session.open("/notes/b.horse")).toBe(true);
    expect(t.log.dialogs).toEqual([]);
    expect(t.editor.content).toEqual(doc("b"));
    expect(t.recent.added).toEqual(["/notes/b.horse"]);
  });

  it("a recent note that's gone shows an error, and is taken off the list", async () => {
    const t = setup();
    expect(await t.session.open("/notes/missing.horse")).toBe(false);
    expect(t.log.errors[0]).toContain("missing");
    expect(t.recent.removed).toEqual(["/notes/missing.horse"]);
    expect(t.editor.loads).toBe(0); // the open note is untouched
  });

  it("a file that fails to open from the Open dialog isn't removed from anything", async () => {
    const t = setup();
    t.disk.set("/notes/junk.horse", new Uint8Array([1, 2, 3]));
    t.chooseOpen("/notes/junk.horse");
    await t.session.open();
    expect(t.recent.removed).toEqual([]);
    expect(t.recent.added).toEqual([]);
  });
});

describe("Export as PDF", () => {
  it("asks where, suggesting the note's name, and exports to that path", async () => {
    const t = setup();
    t.type("Kepler");
    t.chooseSave("/notes/Orbits.horse");
    await t.session.save();
    t.choosePdf("/out/Orbits.pdf");
    expect(await t.session.exportPdf()).toBe(true);
    expect(t.log.dialogs).toContain("pdf:Orbits");
    expect(t.log.pdfs).toEqual(["/out/Orbits.pdf"]);
  });

  it("cancelling the dialog exports nothing", async () => {
    const t = setup();
    t.choosePdf(null);
    expect(await t.session.exportPdf()).toBe(false);
    expect(t.log.pdfs).toEqual([]);
    expect(t.log.errors).toEqual([]);
  });

  it("doesn't change the note: no unsaved mark, same file, same name", async () => {
    const t = setup();
    t.type("x");
    t.chooseSave("/notes/a.horse");
    await t.session.save();
    const before = t.session.getSnapshot();
    t.choosePdf("/out/a.pdf");
    await t.session.exportPdf();
    expect(t.session.getSnapshot()).toEqual(before);
  });

  it("a failed export says so in plain words and keeps the note as it was", async () => {
    const t = setup();
    t.type("unsaved");
    t.choosePdf("/out/x.pdf");
    t.failPdf();
    expect(await t.session.exportPdf()).toBe(false);
    expect(t.log.errors[0]).toContain("Couldn’t export");
    expect(t.log.errors[0]).toContain("no room");
    expect(t.session.getSnapshot().dirty).toBe(true);
  });
});
