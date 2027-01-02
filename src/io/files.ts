// All file access goes through this one interface (ROADMAP.md, Milestone 3).
//
// Why: the Tauri file APIs only exist inside the app window. Behind an
// interface, the rest of horse (and its tests) never need to know whether
// they're running in the app, in a plain browser, or against a fake.
//   tauriFiles.ts    the real thing: native dialogs and the disk
//   browserFiles.ts  a stand-in for the plain browser: upload to open,
//                    download to save (used by `npm run dev` and Playwright)

/** What the user chose to do about unsaved changes. */
export type UnsavedChoice = "save" | "discard" | "cancel";

export interface FileBackend {
  /**
   * Can notes be saved quietly in the background? True in the app. False in the
   * plain browser, where saving means a download and autosave would be a
   * download every few seconds.
   */
  readonly canAutosave: boolean;
  /**
   * A fresh path for an Untitled draft, such as ".../horse/Untitled.horse"
   * (or "Untitled 2" if that name is taken). Drafts sit loose in
   * ~/Documents/horse/, in no stall, until you move them into one (D-022),
   * unless `stall` names the stall you were looking at when you made it.
   */
  newDraftPath(stall?: string): Promise<string>;
  /** Delete a file (used to clear an Untitled draft once you save it elsewhere). */
  remove(path: string): Promise<void>;
  /** Move a note inside ~/Documents/horse to the Trash (the Recycle Bin on Windows). */
  trash(path: string): Promise<void>;
  /**
   * Write `bytes` beside `path` as "Name (kept copy)", for when the file at
   * `path` was changed by someone else. Returns the new file's path.
   */
  saveKeptCopy(path: string, bytes: Uint8Array): Promise<string>;
  /** When the file was last changed, in ms since 1970 (0 if unknown). */
  modified(path: string): Promise<number>;
  /** Does a file or folder exist at `path`? */
  exists(path: string): Promise<boolean>;
  /** The saved recent-documents list (recent.json in the app's data folder), or null if there isn't one yet. */
  loadRecent(): Promise<string | null>;
  saveRecent(text: string): Promise<void>;
  /**
   * Names of the stalls directly inside `parent` (a stall path like "Astronomy",
   * or "" for the top level, ~/Documents/horse/), sorted. Makes the root folder if needed.
   */
  listStalls(parent?: string): Promise<string[]>;
  /** Full paths of the loose .horse files: the ones in ~/Documents/horse/ itself, in no stall. */
  listLooseNotes(): Promise<string[]>;
  /** Move a horse into a stall (or out to the loose pile with ""). Returns its new path. Throws if that name is taken there. */
  moveNote(path: string, toStall: string): Promise<string>;
  /** Full paths of the .horse files in one stall folder (not in sub-folders). */
  listNotes(stall: string): Promise<string[]>;
  /** Make a stall folder inside `parent` ("" = top level). Throws if the name is invalid or already taken. */
  createStall(name: string, parent?: string): Promise<void>;
  /** Rename a stall folder (`from` is its path; it stays in the same place). Throws if the new name is invalid or taken. */
  renameStall(from: string, to: string): Promise<void>;
  /** Delete a stall folder, but only if it has no horses in it. Throws otherwise. */
  removeStall(name: string): Promise<void>;
  /** Give a horse a new name (same folder). Returns its new path. Throws if the name is invalid or taken. */
  renameNote(path: string, to: string): Promise<string>;
  /** Ask a yes/no question in a native dialog. True if they chose the confirm button. */
  confirm(question: string, confirmLabel: string): Promise<boolean>;
  /** Show the Open dialog. Returns the chosen path, or null if cancelled. */
  pickOpen(): Promise<string | null>;
  /** Show the Save dialog, suggesting `suggestedName`. Returns the path, or null if cancelled. */
  pickSave(suggestedName: string): Promise<string | null>;
  /** Show the Save dialog for a PDF, suggesting `suggestedName`. Returns the path, or null if cancelled. */
  pickSavePdf(suggestedName: string): Promise<string | null>;
  /** Show the Save dialog for another kind of file (".tex"…), suggesting `suggestedName`. Null if cancelled. */
  pickSaveFile(suggestedName: string, extension: string, description: string): Promise<string | null>;
  /** Write a text file (an export such as .tex). */
  writeText(path: string, text: string): Promise<void>;
  /** Write the note on screen to `path` as a PDF (D-018). Rejects with a plain message if it can't. */
  exportPdf(path: string): Promise<void>;
  read(path: string): Promise<Uint8Array>;
  /** Replace the file's contents. All or nothing: a crash never leaves half a note. */
  write(path: string, bytes: Uint8Array): Promise<void>;
  /** "Save changes to <name>?" with Save / Don't Save / Cancel. */
  askUnsaved(name: string): Promise<UnsavedChoice>;
  /** Tell the user something went wrong, in plain words. */
  showError(message: string): Promise<void>;
}

export const NOTE_EXTENSION = "horse";

/** "/Users/me/Notes/Orbits.horse" → "Orbits". Works with / or \ paths. */
export function baseName(path: string): string {
  const file = path.split(/[\\/]/).pop() ?? path;
  const dot = file.lastIndexOf(".");
  return dot > 0 ? file.slice(0, dot) : file;
}

/** "/Users/me/Notes/Orbits.horse" → "/Users/me/Notes", and the same for C:\Users\me\Notes. */
export const folderPart = (path: string): string => path.replace(/[\\/][^\\/]*$/, "");

/** "/Users/me/Notes/Orbits.horse" → "Orbits.horse". */
export const filePart = (path: string): string => path.replace(/^.*[\\/]/, "");

/** Is this the plain browser showing the made-up barn (`?demo`)? Never true in the app. */
export function isDemo(): boolean {
  return (
    typeof window !== "undefined" &&
    !("__TAURI_INTERNALS__" in window) &&
    new URLSearchParams(window.location.search).has("demo")
  );
}

/** The backend for where we're running. Loaded lazily so a browser never loads Tauri's code. */
export async function getFileBackend(): Promise<FileBackend> {
  if ("__TAURI_INTERNALS__" in window) return (await import("./tauriFiles")).tauriFiles;
  // `?demo` in the dev server: a made-up barn in memory, for tests and screenshots.
  if (import.meta.env.DEV && isDemo()) return (await import("./demoFiles")).demoFiles;
  return (await import("./browserFiles")).browserFiles;
}
