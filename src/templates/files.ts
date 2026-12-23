// Where your templates are kept: templates.json in the app's data folder, next
// to recent.json (templates can hold pictures, too big for localStorage). In a
// plain browser there's no disk, so localStorage stands in.
import { inTauri } from "../app/inTauri";
import { TemplateStore, type TemplateFiles } from "./store";

const FILE = "templates.json";
const KEY = "horse.templates";

const browser: TemplateFiles = {
  load: async () => window.localStorage.getItem(KEY),
  save: async (text) => window.localStorage.setItem(KEY, text),
  setAside: async (text) => window.localStorage.setItem(`${KEY}.damaged`, text),
};

/** Loaded lazily, so a browser never loads Tauri's code. */
async function appData() {
  const [{ appDataDir, join }, fs] = await Promise.all([import("@tauri-apps/api/path"), import("@tauri-apps/plugin-fs")]);
  const folder = await appDataDir();
  await fs.mkdir(folder, { recursive: true });
  return { fs, at: (name: string) => join(folder, name) };
}

const app: TemplateFiles = {
  async load() {
    const { fs, at } = await appData();
    const path = await at(FILE);
    return (await fs.exists(path)) ? fs.readTextFile(path) : null;
  },
  async save(text) {
    // Written beside it first, then swapped in, so a crash can't leave half a file.
    const { fs, at } = await appData();
    const next = await at(`${FILE}.new`);
    await fs.writeTextFile(next, text);
    await fs.rename(next, await at(FILE));
  },
  async setAside(text) {
    const { fs, at } = await appData();
    await fs.writeTextFile(await at(`templates.damaged-${Date.now()}.json`), text);
  },
};

export const templateStore = new TemplateStore(inTauri() ? app : browser);
