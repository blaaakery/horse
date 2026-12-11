// The one note that's open: which file it came from, its name, and whether it
// has changes that aren't saved. New / Open / Save / Save As and the "save
// changes?" question all live here.
//
// It's plain TypeScript with the editor and the files passed in, so every
// case can be tested without a window (documentSession.test.ts), and the React
// side (useDocument.ts) is a thin layer on top.
import type { JSONContent } from "@tiptap/core";
import { baseName, type FileBackend } from "./files";
import { MnoteError, newMeta, readMnote, writeMnote, type MnoteMeta } from "./mnote";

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
  /** Where the note lives on disk, or null for a note that hasn't been saved yet. */
  path: string | null;
  /** The file name without ".mnote", or "Untitled". */
  name: string;
  /** Are there changes that aren't in the file? */
  dirty: boolean;
}

const UNTITLED = "Untitled";
const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

function describe(error: unknown): string {
  if (error instanceof MnoteError) return error.message;
  return error instanceof Error ? error.message : String(error);
}

export class DocumentSession {
  private state: SessionState = { path: null, name: UNTITLED, dirty: false };
  private meta: MnoteMeta;
  private extras: Record<string, Uint8Array> = {};
  private changes = 0; // counts edits, so a save knows if more came in while it was writing
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly editor: EditorLike,
    private readonly files: FileBackend,
    private readonly app: string,
    private readonly now: () => Date = () => new Date(),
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

  /** Call whenever the user edits the note. */
  markChanged(): void {
    this.changes++;
    if (!this.state.dirty) this.set({ ...this.state, dirty: true });
  }

  /** File ▸ New. Returns false if the user cancelled. */
  async newNote(): Promise<boolean> {
    if (!(await this.confirmDiscard())) return false;
    this.editor.loadContent(EMPTY_DOC);
    this.meta = newMeta(UNTITLED, "", this.now());
    this.extras = {};
    this.changes = 0;
    this.set({ path: null, name: UNTITLED, dirty: false });
    return true;
  }

  /** File ▸ Open…. Returns false if cancelled or the file couldn't be opened. */
  async open(): Promise<boolean> {
    if (!(await this.confirmDiscard())) return false;
    const path = await this.files.pickOpen();
    if (!path) return false;
    let note;
    try {
      note = readMnote(await this.files.read(path));
    } catch (error) {
      // Nothing has changed yet: the note you had is still open.
      await this.files.showError(`Couldn’t open “${baseName(path)}”.\n${describe(error)}`);
      return false;
    }
    this.editor.loadContent(note.content);
    this.meta = note.meta;
    this.extras = note.extras;
    this.changes = 0;
    this.set({ path, name: baseName(path), dirty: false });
    return true;
  }

  /** File ▸ Save. A note with no file yet gets the Save dialog, like Save As. */
  save(): Promise<boolean> {
    return this.state.path ? this.writeTo(this.state.path) : this.saveAs();
  }

  /** File ▸ Save As…. Returns false if cancelled or the save failed. */
  async saveAs(): Promise<boolean> {
    const path = await this.files.pickSave(this.state.name);
    return path ? this.writeTo(path) : false;
  }

  /**
   * Before something that would lose the open note (New, Open, closing the
   * window): true means go ahead. Asks "save changes?" only if there are any.
   */
  async confirmDiscard(): Promise<boolean> {
    if (!this.state.dirty) return true;
    const choice = await this.files.askUnsaved(this.state.name);
    if (choice === "cancel") return false;
    if (choice === "discard") return true;
    return this.save(); // if the save is cancelled or fails, we stay
  }

  private async writeTo(path: string): Promise<boolean> {
    const atStart = this.changes;
    const name = baseName(path);
    const meta: MnoteMeta = { ...this.meta, title: name, modified: this.now().toISOString() };
    try {
      const bytes = writeMnote({ content: this.editor.getJSON(), meta, extras: this.extras }, this.app);
      await this.files.write(path, bytes);
    } catch (error) {
      await this.files.showError(`Couldn’t save “${name}”.\n${describe(error)}`);
      return false;
    }
    this.meta = meta;
    // Typing during the write isn't in the file, so the note stays "changed".
    this.set({ path, name, dirty: this.changes !== atStart });
    return true;
  }
}
