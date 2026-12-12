// The real file backend: native macOS dialogs and the disk, through Tauri's plugins.
import { invoke } from "@tauri-apps/api/core";
import { appDataDir, documentDir, join } from "@tauri-apps/api/path";
import { message, open, save } from "@tauri-apps/plugin-dialog";
import { exists, mkdir, readDir, readFile, readTextFile, remove, writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { DEFAULT_NOTEBOOK, MNOTE_EXTENSION, type FileBackend, type UnsavedChoice } from "./files";
import { validateNotebookName } from "./notebooks";

const RECENT_FILE = "recent.json";
const FILTERS = [{ name: "noted note", extensions: [MNOTE_EXTENSION] }];

/** ~/Documents/noted: every notebook is a folder in here. Made if it isn't there. */
async function notebooksRoot(): Promise<string> {
  const root = await join(await documentDir(), "noted");
  await mkdir(root, { recursive: true });
  return root;
}

export const tauriFiles: FileBackend = {
  canAutosave: true,

  async newDraftPath() {
    const folder = await join(await notebooksRoot(), DEFAULT_NOTEBOOK);
    await mkdir(folder, { recursive: true });
    for (let n = 1; ; n++) {
      const path = await join(folder, `${n === 1 ? "Untitled" : `Untitled ${n}`}.${MNOTE_EXTENSION}`);
      if (!(await exists(path))) return path;
    }
  },

  remove: (path) => remove(path),

  exists: (path) => exists(path),

  async loadRecent() {
    const path = await join(await appDataDir(), RECENT_FILE);
    return (await exists(path)) ? readTextFile(path) : null;
  },

  async saveRecent(text) {
    const folder = await appDataDir();
    await mkdir(folder, { recursive: true });
    await writeTextFile(await join(folder, RECENT_FILE), text);
  },

  async listNotebooks() {
    const entries = await readDir(await notebooksRoot());
    return entries
      .filter((e) => e.isDirectory && !e.name.startsWith("."))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b));
  },

  async listNotes(notebook) {
    const folder = await join(await notebooksRoot(), notebook);
    const entries = await readDir(folder);
    const names = entries
      .filter((e) => e.isFile && e.name.endsWith(`.${MNOTE_EXTENSION}`) && !e.name.startsWith("."))
      .map((e) => e.name);
    return Promise.all(names.map((name) => join(folder, name)));
  },

  async createNotebook(name) {
    const checked = validateNotebookName(name);
    if (!checked.ok) throw new Error(checked.reason);
    const folder = await join(await notebooksRoot(), checked.name);
    if (await exists(folder)) throw new Error(`There's already a notebook called “${checked.name}”.`);
    await mkdir(folder);
  },

  // The dialogs start in your notebooks, not wherever the last app left off.
  async pickOpen() {
    const chosen = await open({
      multiple: false,
      directory: false,
      filters: FILTERS,
      defaultPath: await notebooksRoot(),
    });
    return typeof chosen === "string" ? chosen : null;
  },

  async pickSave(suggestedName) {
    const folder = await join(await notebooksRoot(), DEFAULT_NOTEBOOK);
    await mkdir(folder, { recursive: true });
    return save({
      defaultPath: await join(folder, `${suggestedName}.${MNOTE_EXTENSION}`),
      filters: FILTERS,
    });
  },

  async pickSavePdf(suggestedName) {
    const folder = await join(await notebooksRoot(), DEFAULT_NOTEBOOK);
    await mkdir(folder, { recursive: true });
    return save({
      defaultPath: await join(folder, `${suggestedName}.pdf`),
      filters: [{ name: "PDF document", extensions: ["pdf"] }],
    });
  },

  // The Rust side (src-tauri/src/pdf.rs) prints the window's page into the file.
  exportPdf: (path) => invoke("export_pdf", { path }),

  read: (path) => readFile(path),

  write: (path, bytes) => writeFile(path, bytes),

  async askUnsaved(name): Promise<UnsavedChoice> {
    const answer = await message(`Do you want to save the changes you made to “${name}”?`, {
      title: "noted",
      kind: "warning",
      buttons: { yes: "Save", no: "Don’t Save", cancel: "Cancel" },
    });
    if (answer === "Save") return "save";
    if (answer === "Don’t Save") return "discard";
    return "cancel";
  },

  async showError(text) {
    await message(text, { title: "noted", kind: "error" });
  },
};
