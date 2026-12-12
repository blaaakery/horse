// A stand-in file backend for the plain browser (`npm run dev` without Tauri,
// and Playwright). There's no disk, so: Open picks a file with an upload
// dialog, Save downloads it. It exists so the rest of the app, and its
// browser tests, can run the same code as the real app.
import { MNOTE_EXTENSION, type FileBackend, type UnsavedChoice } from "./files";

// Files the user picked, kept so read() can hand them back by "path" (their name).
const picked = new Map<string, File>();

function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = `.${MNOTE_EXTENSION}`;
    input.addEventListener("change", () => resolve(input.files?.[0] ?? null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

export const browserFiles: FileBackend = {
  // No disk to save to quietly (see FileBackend.canAutosave), so no drafts either.
  canAutosave: false,
  newDraftPath: () => Promise.reject(new Error("The browser stand-in has no draft folder.")),
  remove: () => Promise.resolve(),
  // A browser can't reopen a file by path, so there's nothing to remember or list.
  exists: () => Promise.resolve(false),
  loadRecent: () => Promise.resolve(null),
  saveRecent: () => Promise.resolve(),
  listNotebooks: () => Promise.resolve([]),
  listNotes: () => Promise.resolve([]),
  createNotebook: () => Promise.reject(new Error("Notebooks are folders, so they need the app.")),

  // No dialog to show, and no way to write a file silently: the browser's own
  // print window has "Save as PDF", so that's the stand-in.
  pickSavePdf: (suggestedName) => Promise.resolve(`${suggestedName}.pdf`),
  exportPdf() {
    window.print();
    return Promise.resolve();
  },

  async pickOpen() {
    const file = await pickFile();
    if (!file) return null;
    picked.set(file.name, file);
    return file.name;
  },

  // No dialog to show: the browser's download takes the suggested name.
  pickSave: (suggestedName) => Promise.resolve(`${suggestedName}.${MNOTE_EXTENSION}`),

  async read(path) {
    const file = picked.get(path);
    if (!file) throw new Error(`${path} was not picked in this session.`);
    return new Uint8Array(await file.arrayBuffer());
  },

  write(path, bytes) {
    // Copy into a plain ArrayBuffer-backed array: Blob wants that exact type.
    const blob = new Blob([new Uint8Array(bytes)], { type: "application/zip" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = path;
    link.click();
    URL.revokeObjectURL(url);
    return Promise.resolve();
  },

  askUnsaved(name): Promise<UnsavedChoice> {
    // confirm() only has two buttons: OK saves, Cancel keeps editing.
    return Promise.resolve(window.confirm(`Save changes to “${name}”?`) ? "save" : "cancel");
  },

  showError(message) {
    window.alert(message);
    return Promise.resolve();
  },
};
