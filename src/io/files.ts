// All file access goes through this one interface (ROADMAP.md, Milestone 3).
//
// Why: the Tauri file APIs only exist inside the app window. Behind an
// interface, the rest of noted (and its tests) never need to know whether
// they're running in the app, in a plain browser, or against a fake.
//   tauriFiles.ts    the real thing: native dialogs and the disk
//   browserFiles.ts  a stand-in for the plain browser: upload to open,
//                    download to save (used by `npm run dev` and Playwright)

/** What the user chose to do about unsaved changes. */
export type UnsavedChoice = "save" | "discard" | "cancel";

/** Where notes go until you save them somewhere yourself: ~/Documents/noted/<this>/ (D-019). */
export const DEFAULT_NOTEBOOK = "Notes";

export interface FileBackend {
  /**
   * Can notes be saved quietly in the background? True in the app. False in the
   * plain browser, where saving means a download and autosave would be a
   * download every few seconds.
   */
  readonly canAutosave: boolean;
  /**
   * A fresh path for an Untitled draft in the default notebook, such as
   * ".../noted/Notes/Untitled.mnote" (or "Untitled 2" if that name is taken).
   * Makes the folder if it isn't there yet.
   */
  newDraftPath(): Promise<string>;
  /** Delete a file (used to clear an Untitled draft once you save it elsewhere). */
  remove(path: string): Promise<void>;
  /** Does a file or folder exist at `path`? */
  exists(path: string): Promise<boolean>;
  /** The saved recent-documents list (recent.json in the app's data folder), or null if there isn't one yet. */
  loadRecent(): Promise<string | null>;
  saveRecent(text: string): Promise<void>;
  /** Names of the notebooks: the folders in ~/Documents/noted/, sorted. Makes the folder if needed. */
  listNotebooks(): Promise<string[]>;
  /** Full paths of the .mnote files in one notebook folder (not in sub-folders). */
  listNotes(notebook: string): Promise<string[]>;
  /** Make a notebook folder. Throws if the name is invalid or already taken. */
  createNotebook(name: string): Promise<void>;
  /** Show the Open dialog. Returns the chosen path, or null if cancelled. */
  pickOpen(): Promise<string | null>;
  /** Show the Save dialog, suggesting `suggestedName`. Returns the path, or null if cancelled. */
  pickSave(suggestedName: string): Promise<string | null>;
  /** Show the Save dialog for a PDF, suggesting `suggestedName`. Returns the path, or null if cancelled. */
  pickSavePdf(suggestedName: string): Promise<string | null>;
  /** Write the note on screen to `path` as a PDF (D-018). Rejects with a plain message if it can't. */
  exportPdf(path: string): Promise<void>;
  read(path: string): Promise<Uint8Array>;
  write(path: string, bytes: Uint8Array): Promise<void>;
  /** "Save changes to <name>?" with Save / Don't Save / Cancel. */
  askUnsaved(name: string): Promise<UnsavedChoice>;
  /** Tell the user something went wrong, in plain words. */
  showError(message: string): Promise<void>;
}

export const MNOTE_EXTENSION = "mnote";

/** "/Users/me/Notes/Orbits.mnote" → "Orbits". Works with / or \ paths. */
export function baseName(path: string): string {
  const file = path.split(/[\\/]/).pop() ?? path;
  const dot = file.lastIndexOf(".");
  return dot > 0 ? file.slice(0, dot) : file;
}

/** The backend for where we're running. Loaded lazily so a browser never loads Tauri's code. */
export async function getFileBackend(): Promise<FileBackend> {
  if ("__TAURI_INTERNALS__" in window) return (await import("./tauriFiles")).tauriFiles;
  return (await import("./browserFiles")).browserFiles;
}
