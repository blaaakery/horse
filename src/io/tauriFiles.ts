// The real file backend: native macOS dialogs and the disk, through Tauri's plugins.
import { message, open, save } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";
import { MNOTE_EXTENSION, type FileBackend, type UnsavedChoice } from "./files";

const FILTERS = [{ name: "noted note", extensions: [MNOTE_EXTENSION] }];

export const tauriFiles: FileBackend = {
  async pickOpen() {
    const chosen = await open({ multiple: false, directory: false, filters: FILTERS });
    return typeof chosen === "string" ? chosen : null;
  },

  async pickSave(suggestedName) {
    return save({ defaultPath: `${suggestedName}.${MNOTE_EXTENSION}`, filters: FILTERS });
  },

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
