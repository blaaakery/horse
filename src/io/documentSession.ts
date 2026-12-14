// The one note that's open: which file it came from, its name, and whether it
// has changes that aren't saved. New / Open / Save / Save As, autosave, and the
// "save changes?" question all live here.
//
// It's plain TypeScript with the editor and the files passed in, so every
// case can be tested without a window (documentSession.test.ts), and the React
// side (useDocument.ts) is a thin layer on top.
import type { JSONContent } from "@tiptap/core";
import { baseName, type FileBackend } from "./files";
import type { RecentStore } from "./recent";
import { HorseNoteError, newMeta, readHorseNote, writeHorseNote, type HorseNoteMeta } from "./horseNote";
import { toLatexDocument } from "./latexExport";

/** The two things the session needs from the editor. */
export interface EditorLike {
  getJSON(): JSONContent;
  /**
   * Replace the whole document. This is not an edit: it must not be undoable
   * (Undo shouldn't empty a note you just opened) and must not mark it changed.
   */
  loadContent(content: JSONContent): void;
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
}

/** How long after your last keystroke the note is saved in the background. */
export const AUTOSAVE_MS = 2000;

const UNTITLED = "Untitled";
const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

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

  /** File ▸ New, or New horse in the barn (pass the stall you're looking at). Returns false if the user cancelled. */
  async newNote(stall = ""): Promise<boolean> {
    if (!(await this.confirmDiscard())) return false;
    await this.dropEmptyDraft();
    this.editor.loadContent(EMPTY_DOC);
    this.reset(newMeta(UNTITLED, "", this.now()), {});
    this.draftStall = stall;
    this.set({ path: null, name: UNTITLED, dirty: false, draft: false });
    return true;
  }

  /**
   * File ▸ Open… (shows the dialog), or File ▸ Recent Documents (pass the
   * path). Returns false if cancelled or the file couldn't be opened.
   */
  async open(known?: string): Promise<boolean> {
    if (!(await this.confirmDiscard())) return false;
    const path = known ?? (await this.files.pickOpen());
    if (!path) return false;
    let note;
    try {
      note = readHorseNote(await this.files.read(path));
    } catch (error) {
      // Nothing has changed yet: the note you had is still open.
      await this.files.showError(`Couldn’t open “${baseName(path)}”.\n${describe(error)}`);
      // A recent entry that can't be read has been moved or deleted: stop offering it.
      if (known) this.recent?.remove(known);
      return false;
    }
    await this.dropEmptyDraft();
    this.editor.loadContent(note.content);
    this.reset(note.meta, note.extras);
    this.set({ path, name: baseName(path), dirty: false, draft: false });
    this.recent?.add(path);
    return true;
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
  async exportLatex(): Promise<boolean> {
    const path = await this.files.pickSaveFile(this.state.name, "tex", "LaTeX document");
    if (!path) return false;
    try {
      await this.files.writeText(path, toLatexDocument(this.editor.getJSON(), this.state.name));
      return true;
    } catch (error) {
      await this.files.showError(`Couldn’t export “${this.state.name}” as LaTeX.\n${describe(error)}`);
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
  }

  /** File ▸ Save. A note with no file of your own yet (or just a draft) gets the Save dialog. */
  save(): Promise<boolean> {
    const { path, draft } = this.state;
    return path && !draft ? this.writeTo(path, { draft: false }) : this.saveAs();
  }

  /** File ▸ Save As…. Returns false if cancelled or the save failed. */
  async saveAs(): Promise<boolean> {
    await this.autosaving; // don't let a background save recreate the draft we're about to remove
    const path = await this.files.pickSave(this.state.name);
    if (!path) return false;
    const leftBehind = this.state.draft ? this.state.path : null;
    const saved = await this.writeTo(path, { draft: false });
    if (saved && leftBehind && leftBehind !== path) {
      // The note now lives where you chose; the Untitled draft is no longer needed.
      await this.files.remove(leftBehind).catch(() => undefined);
    }
    return saved;
  }

  /**
   * Before something that would lose the open note (New, Open, closing the
   * window): true means go ahead. If there are changes, they're saved quietly
   * first when that's possible, so there's nothing to ask. Only when it isn't
   * (or the save failed) does the "save changes?" question appear.
   */
  async confirmDiscard(): Promise<boolean> {
    if (!this.state.dirty) return true;
    if (await this.autosaveNow()) return true;
    const choice = await this.files.askUnsaved(this.state.name);
    if (choice === "cancel") return false;
    if (choice === "discard") return true;
    return this.save(); // if the save is cancelled or fails, we stay
  }

  /** Save in the background, without dialogs. True if the note is now on disk. */
  private autosaveNow(): Promise<boolean> {
    this.cancelTimer();
    if (!this.files.canAutosave) return Promise.resolve(false);
    this.autosaving ??= this.autosave().finally(() => (this.autosaving = null));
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

  /** An Untitled draft with nothing in it is just clutter: remove it when leaving it. */
  private async dropEmptyDraft(): Promise<void> {
    const { path, draft } = this.state;
    if (draft && path && isBlank(this.editor.getJSON())) {
      await this.files.remove(path).catch(() => undefined);
    }
  }

  private async writeTo(path: string, options: { draft: boolean; quiet?: boolean }): Promise<boolean> {
    const atStart = this.changes;
    const name = baseName(path);
    const meta: HorseNoteMeta = { ...this.meta, title: name, modified: this.now().toISOString() };
    try {
      const bytes = writeHorseNote({ content: this.editor.getJSON(), meta, extras: this.extras }, this.app);
      await this.files.write(path, bytes);
    } catch (error) {
      const message = `Couldn’t save “${name}”.\n${describe(error)}`;
      if (options.quiet) return this.autosaveFailed(message);
      await this.files.showError(message);
      return false;
    }
    this.autosaveFailing = false;
    this.meta = meta;
    // Typing during the write isn't in the file, so the note stays "changed".
    this.set({ path, name, dirty: this.changes !== atStart, draft: options.draft });
    // Only a save you asked for counts: not an Untitled draft, and not the quiet
    // autosave (which would rewrite the list every 2 seconds for nothing).
    if (!options.draft && !options.quiet) this.recent?.add(path);
    return true;
  }
}
