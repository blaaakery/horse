// The one note that's open: which file it came from, its name, and whether it
// has changes that aren't saved. New / Open / Save / Save As, autosave, and the
// "save changes?" question all live here.
//
// Never losing a note shapes it: saves take turns, New and Open take turns,
// anything typed while something slow was happening is saved before the note
// is left, and a file changed by someone else (iCloud, another copy of horse)
// is never written over: ours goes beside it as "Name (kept copy)".
//
// It's plain TypeScript with the editor and the files passed in, so every
// case can be tested without a window (documentSession.test.ts), and the React
// side (useDocument.ts) is a thin layer on top.
import type { JSONContent } from "@tiptap/core";
import { baseName, type FileBackend } from "./files";
import type { RecentStore } from "./recent";
import { HorseNoteError, newMeta, readHorseNote, writeHorseNote, type HorseNoteMeta } from "./horseNote";
import { toDocx } from "./docxExport";
import { toLatexDocument } from "./latexExport";
import { toMarkdown } from "./markdownExport";

/** The two things the session needs from the editor. */
export interface EditorLike {
  getJSON(): JSONContent;
  /**
   * Replace the whole document. This is not an edit: it must not be undoable
   * (Undo shouldn't empty a note you just opened) and must not mark it changed.
   */
  loadContent(content: JSONContent): void;
  /**
   * The other files a note carries that the app edits (symbols.json). `null`
   * leaves a file out of the note. Called on every save.
   */
  getFiles?(): Record<string, Uint8Array | null>;
  /** The files of a note that was just opened or started (empty for a new one). */
  loadFiles?(files: Readonly<Record<string, Uint8Array>>): void;
  /** Put anything typed that isn't in the document yet (a formula being edited) into it. */
  flush?(): void;
  /** The note at `path` is about to be replaced: remember where you were in it. */
  leaving?(path: string): void;
  /** The note at `path` was just loaded: put the caret back. */
  opened?(path: string): void;
}

export interface SessionState {
  /** Where the note lives on disk, or null before anything has been written. */
  path: string | null;
  /** The file name without ".horse", or "Untitled". */
  name: string;
  /** Are there changes that aren't in the file yet? */
  dirty: boolean;
  /**
   * True while the note is only an Untitled draft that autosave made in the
   * default stall (D-019). You haven't saved it yourself: ⌘S still asks
   * where to put it, and then the draft file is removed.
   */
  draft: boolean;
  /** Something to tell you without stopping you (shown as a line, not a dialog). */
  notice?: string;
}

/** How long after your last keystroke the note is saved in the background. */
export const AUTOSAVE_MS = 2000;

const UNTITLED = "Untitled";
const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

function describe(error: unknown): string {
  if (error instanceof HorseNoteError) return error.message;
  return error instanceof Error ? error.message : String(error);
}

/** A note with nothing in it but empty paragraphs. */
function isBlank(doc: JSONContent): boolean {
  return (doc.content ?? []).every((node) => node.type === "paragraph" && !node.content?.length);
}

export class DocumentSession {
  private state: SessionState = { path: null, name: UNTITLED, dirty: false, draft: false };
  private meta: HorseNoteMeta;
  /** The stall a still-unsaved new horse will be created in ("" = loose). */
  private draftStall = "";
  private extras: Record<string, Uint8Array> = {};
  private changes = 0; // counts edits, so a save knows if more came in while it was writing
  private timer: ReturnType<typeof setTimeout> | null = null;
  private autosaving: Promise<boolean> | null = null;
  private autosaveFailing = false; // so a broken disk is reported once, not every 2 seconds
  /** What the open note's file held when we last read or wrote it, to notice other people's changes. */
  private disk: Uint8Array | null = null;
  private generation = 0; // which note is open; a save meant for an earlier one must not run
  private writing: Promise<unknown> = Promise.resolve();
  private moving: Promise<unknown> = Promise.resolve();
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly editor: EditorLike,
    private readonly files: FileBackend,
    private readonly app: string,
    private readonly now: () => Date = () => new Date(),
    private readonly autosaveMs: number = AUTOSAVE_MS,
    private readonly recent?: Pick<RecentStore, "add" | "remove">,
  ) {
    this.meta = newMeta(UNTITLED, "", now());
  }

  // For React's useSyncExternalStore.
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = (): SessionState => this.state;

  private set(next: SessionState): void {
    this.state = next;
    this.listeners.forEach((l) => l());
  }

  /** Stop the autosave timer (when the editor goes away). */
  dispose(): void {
    this.cancelTimer();
  }

  /** Call whenever the user edits the note. Starts (or restarts) the autosave countdown. */
  markChanged(): void {
    this.changes++;
    if (!this.state.dirty) this.set({ ...this.state, dirty: true });
    if (!this.files.canAutosave) return;
    this.cancelTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.autosaveNow();
    }, this.autosaveMs);
  }

  private cancelTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Saves run one at a time, in order: an older one can never finish on top of a newer one. */
  private inTurn<T>(job: () => Promise<T>): Promise<T> {
    const done = this.writing.then(job);
    this.writing = done.catch(() => undefined);
    return done;
  }

  /** New, Open and reload also take turns (two files double-clicked at once). */
  private oneAtATime<T>(job: () => Promise<T>): Promise<T> {
    const done = this.moving.then(job);
    this.moving = done.catch(() => undefined);
    return done;
  }

  /** File ▸ New, or New horse in the barn (pass the stall you're looking at). Returns false if the user cancelled. */
  newNote(stall = ""): Promise<boolean> {
    return this.oneAtATime(async () => {
      if (!(await this.confirmDiscard())) return false;
      const drop = this.emptyDraft();
      this.leave();
      this.editor.loadContent(EMPTY_DOC);
      this.editor.loadFiles?.({});
      this.reset(newMeta(UNTITLED, "", this.now()), {});
      this.draftStall = stall;
      this.set({ path: null, name: UNTITLED, dirty: false, draft: false });
      await this.removeDraft(drop);
      return true;
    });
  }

  /**
   * File ▸ Open… (shows the dialog), or File ▸ Recent Documents (pass the
   * path). Returns false if cancelled or the file couldn't be opened.
   */
  open(known?: string): Promise<boolean> {
    return this.oneAtATime(async () => {
      if (!(await this.confirmDiscard())) return false;
      const path = known ?? (await this.files.pickOpen());
      if (!path) return false;
      try {
        let bytes: Uint8Array;
        for (;;) {
          const before = this.changes;
          bytes = await this.files.read(path);
          // Typed while the file was being read? Save that too before replacing it.
          if (this.changes === before) break;
          if (!(await this.confirmDiscard())) return false;
        }
        // Already open and nothing to reload: keep the caret and Undo.
        if (path === this.state.path && !this.state.dirty && this.disk && sameBytes(bytes, this.disk)) {
          this.recent?.add(path);
          return true;
        }
        const drop = this.emptyDraft();
        this.load(path, bytes);
        this.recent?.add(path);
        if (drop !== path) await this.removeDraft(drop);
        return true;
      } catch (error) {
        // Nothing has changed yet: the note you had is still open.
        await this.files.showError(`Couldn’t open “${baseName(path)}”.\n${describe(error)}`);
        // A recent entry that can't be read has been moved or deleted: stop offering it.
        if (known) this.recent?.remove(known);
        return false;
      }
    });
  }

  /**
   * If the open note's file was changed somewhere else and you haven't typed
   * since, show the new version. Called when the window comes to the front.
   */
  refresh(): Promise<void> {
    return this.oneAtATime(async () => {
      await this.writing;
      const { path, dirty } = this.state;
      if (!path || dirty || !this.disk) return;
      const before = this.changes;
      try {
        const bytes = await this.files.read(path);
        if (this.changes !== before || !this.disk || sameBytes(bytes, this.disk)) return;
        this.load(path, bytes);
      } catch {
        // Half-downloaded or gone: keep what's on screen.
      }
    });
  }

  /** Put the file's note on screen. Throws (changing nothing) if it can't be shown. */
  private load(path: string, bytes: Uint8Array): void {
    const note = readHorseNote(bytes);
    this.leave();
    this.editor.loadContent(note.content);
    this.editor.loadFiles?.(note.extras);
    this.reset(note.meta, note.extras);
    this.disk = bytes;
    this.editor.opened?.(path);
    this.set({ path, name: baseName(path), dirty: false, draft: false });
  }

  private leave(): void {
    if (this.state.path) this.editor.leaving?.(this.state.path);
  }

  /**
   * File ▸ Export as PDF…. Asks where to put it (suggesting the note's name)
   * and writes it in one go. It doesn't touch the note: no "changed" mark, no
   * new file name. Returns false if cancelled or it failed.
   */
  async exportPdf(): Promise<boolean> {
    const path = await this.files.pickSavePdf(this.state.name);
    if (!path) return false;
    try {
      await this.files.exportPdf(path);
      return true;
    } catch (error) {
      await this.files.showError(`Couldn’t export “${this.state.name}” as a PDF.\n${describe(error)}`);
      return false;
    }
  }

  /** File ▸ Export as LaTeX…: asks where, then writes the note as a .tex file. False if cancelled or it failed. */
  exportLatex(): Promise<boolean> {
    return this.exportFile("tex", "LaTeX document", "LaTeX", (path) =>
      this.files.writeText(path, toLatexDocument(this.editor.getJSON(), this.state.name)),
    );
  }

  /** File ▸ Export as Word…: the note as a .docx, formulas as Word equations. */
  exportDocx(): Promise<boolean> {
    return this.exportFile("docx", "Word document", "a Word document", async (path) =>
      this.files.write(path, await toDocx(this.editor.getJSON(), this.state.name)),
    );
  }

  /** File ▸ Export as Markdown…. */
  exportMarkdown(): Promise<boolean> {
    return this.exportFile("md", "Markdown document", "Markdown", (path) =>
      this.files.writeText(path, toMarkdown(this.editor.getJSON(), this.state.name)),
    );
  }

  private async exportFile(extension: string, description: string, as: string, write: (path: string) => Promise<void>): Promise<boolean> {
    const path = await this.files.pickSaveFile(this.state.name, extension, description);
    if (!path) return false;
    try {
      await write(path);
      return true;
    } catch (error) {
      await this.files.showError(`Couldn’t export “${this.state.name}” as ${as}.\nTry another folder.\n${describe(error)}`);
      return false;
    }
  }

  private reset(meta: HorseNoteMeta, extras: Record<string, Uint8Array>): void {
    this.cancelTimer();
    this.draftStall = "";
    this.meta = meta;
    this.extras = extras;
    this.changes = 0;
    this.autosaveFailing = false;
    this.disk = null;
    this.generation++;
  }

  /** File ▸ Save. A note with no file of your own yet (or just a draft) gets the Save dialog. */
  save(): Promise<boolean> {
    const { path, draft } = this.state;
    if (!path || draft) return this.saveAs();
    this.editor.flush?.();
    const generation = this.generation;
    return this.inTurn(async () => {
      if (generation !== this.generation) return false;
      return this.writeTo(this.state.path ?? path, { draft: false });
    });
  }

  /** File ▸ Save As…. Returns false if cancelled or the save failed. */
  async saveAs(): Promise<boolean> {
    this.editor.flush?.();
    await this.writing;
    const generation = this.generation;
    const path = await this.files.pickSave(this.state.name);
    if (!path) return false;
    return this.inTurn(async () => {
      if (generation !== this.generation) return false;
      // Looked up now: autosave may have made a draft while the dialog was up.
      const leftBehind = this.state.draft ? this.state.path : null;
      // Choosing a file that isn't the open one means "write here", whatever it holds.
      if (path !== this.state.path) this.disk = null;
      const saved = await this.writeTo(path, { draft: false });
      if (saved && leftBehind && leftBehind !== path) {
        // The note now lives where you chose; the Untitled draft is no longer needed.
        await this.files.remove(leftBehind).catch(() => undefined);
      }
      return saved;
    });
  }

  /**
   * Before something that would lose the open note (New, Open, closing the
   * window): true means go ahead. If there are changes, they're saved quietly
   * first when that's possible, so there's nothing to ask. Only when it isn't
   * (or the save failed) does the "save changes?" question appear.
   */
  async confirmDiscard(): Promise<boolean> {
    this.editor.flush?.();
    await this.writing;
    // More can be typed while a save is being written: go round until it's all in.
    while (this.state.dirty) {
      if (!(await this.autosaveNow())) break;
    }
    if (!this.state.dirty) return true;
    const choice = await this.files.askUnsaved(this.state.name);
    if (choice === "cancel") return false;
    if (choice === "discard") return true;
    return this.save(); // if the save is cancelled or fails, we stay
  }

  /**
   * Save now if there's anything unsaved, without dialogs: the window lost
   * focus (you may be about to quit), or the barn is about to read the files.
   */
  async saveNow(): Promise<void> {
    this.editor.flush?.();
    await (this.state.dirty ? this.autosaveNow() : this.writing);
  }

  dismissNotice(): void {
    const { path, name, dirty, draft } = this.state;
    this.set({ path, name, dirty, draft });
  }

  /** Save in the background, without dialogs. True if the note is now on disk. */
  private autosaveNow(): Promise<boolean> {
    this.cancelTimer();
    if (!this.files.canAutosave) return Promise.resolve(false);
    this.autosaving ??= this.inTurn(() => this.autosave()).finally(() => (this.autosaving = null));
    return this.autosaving;
  }

  private async autosave(): Promise<boolean> {
    let { path, draft } = this.state;
    if (!path) {
      // First edit of an untitled note: it gets a draft, loose (in no stall yet).
      try {
        path = await this.files.newDraftPath(this.draftStall);
      } catch (error) {
        return this.autosaveFailed(`Couldn’t start saving this note.\n${describe(error)}`);
      }
      draft = true;
      this.meta = { ...this.meta, stall: this.draftStall };
    }
    return this.writeTo(path, { draft, quiet: true });
  }

  private async autosaveFailed(message: string): Promise<boolean> {
    if (!this.autosaveFailing) {
      this.autosaveFailing = true;
      await this.files.showError(message);
    }
    return false;
  }

  /** The path of an Untitled draft with nothing in it: just clutter, removed when leaving it. */
  private emptyDraft(): string | null {
    const { path, draft } = this.state;
    const extras = Object.values(this.editor.getFiles?.() ?? {}).some(Boolean);
    return draft && path && !extras && isBlank(this.editor.getJSON()) ? path : null;
  }

  private async removeDraft(path: string | null): Promise<void> {
    if (path) await this.inTurn(() => this.files.remove(path)).catch(() => undefined);
  }

  /** Has someone else changed the open note's file since we last saw it? */
  private async changedElsewhere(path: string): Promise<boolean> {
    if (path !== this.state.path || !this.disk) return false;
    let now: Uint8Array;
    try {
      now = await this.files.read(path);
    } catch (error) {
      // Gone (moved or deleted): just write it again. There but unreadable: don't risk it.
      if (await this.files.exists(path)) throw error;
      return false;
    }
    return !sameBytes(now, this.disk);
  }

  private async writeTo(path: string, options: { draft: boolean; quiet?: boolean }): Promise<boolean> {
    let name = baseName(path);
    let target = path;
    let { draft } = options;
    let notice = this.state.notice;
    let atStart: number;
    let meta: HorseNoteMeta;
    try {
      const elsewhere = await this.changedElsewhere(path);
      atStart = this.changes;
      meta = { ...this.meta, title: name, modified: this.now().toISOString() };
      const extras = { ...this.extras };
      for (const [file, data] of Object.entries(this.editor.getFiles?.() ?? {})) {
        if (data) extras[file] = data;
        else delete extras[file];
      }
      const bytes = writeHorseNote({ content: this.editor.getJSON(), meta, extras }, this.app);
      if (elsewhere) {
        target = await this.files.saveKeptCopy(path, bytes);
        draft = false;
        notice = `“${name}” was changed somewhere else, so your version was saved beside it as “${baseName(target)}”.`;
        name = baseName(target);
        meta.title = name;
      } else {
        await this.files.write(target, bytes);
      }
      this.disk = bytes;
    } catch (error) {
      const message = `Couldn’t save “${name}”.\n${describe(error)}`;
      if (options.quiet) return this.autosaveFailed(message);
      await this.files.showError(message);
      return false;
    }
    this.autosaveFailing = false;
    this.meta = meta;
    // Typing during the write isn't in the file, so the note stays "changed".
    this.set({ path: target, name, dirty: this.changes !== atStart, draft, ...(notice ? { notice } : {}) });
    // Only a save you asked for counts: not an Untitled draft, and not the quiet
    // autosave (which would rewrite the list every 2 seconds for nothing).
    if (target !== path || (!draft && !options.quiet)) this.recent?.add(target);
    return true;
  }
}
