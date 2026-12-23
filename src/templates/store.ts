// Your own templates (File ▸ Save as Template…): read, add, rename, remove.
// Where the text is kept is passed in (files.ts), so this can be tested alone.
//
// These hold your work, so the rule is never to lose any: if the list can't be
// read, nothing is written over it; an entry this build doesn't understand is
// written back as it was; and a damaged file is put aside first.
import type { NoteSymbol } from "../math/symbols";
import type { Template } from "./types";

export interface TemplateFiles {
  /** The saved list, or null if there isn't one yet. Throws if it's there but can't be read. */
  load(): Promise<string | null>;
  save(text: string): Promise<void>;
  /** Keep a copy of a damaged list, before it's replaced. */
  setAside(text: string): Promise<void>;
}

interface Saved {
  templates: Template[];
  /** Entries that couldn't be understood, kept as they were. */
  others: unknown[];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function symbolsOf(raw: unknown): NoteSymbol[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (s): s is NoteSymbol =>
      isObject(s) &&
      typeof s.name === "string" &&
      typeof s.latex === "string" &&
      typeof s.meaning === "string" &&
      typeof s.unit === "string" &&
      (s.value === null || typeof s.value === "number"),
  );
}

function templateOf(raw: unknown): Template | null {
  if (!isObject(raw)) return null;
  const { id, name, description, content, symbols } = raw;
  if (typeof id !== "string" || id === "") return null;
  if (!isObject(content) || content.type !== "doc") return null;
  return {
    id,
    name: typeof name === "string" && name.trim() !== "" ? name : "Untitled",
    description: typeof description === "string" ? description : "",
    content,
    symbols: symbolsOf(symbols),
  };
}

/** The saved text as templates. Null if the text isn't a template list at all. */
export function parseTemplates(text: string | null): Saved | null {
  if (text === null || text.trim() === "") return { templates: [], others: [] };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(data) || !Array.isArray(data.templates)) return null;
  const saved: Saved = { templates: [], others: [] };
  for (const raw of data.templates) {
    const t = templateOf(raw);
    if (t && !saved.templates.some((x) => x.id === t.id)) saved.templates.push(t);
    else saved.others.push(raw);
  }
  return saved;
}

export function serializeTemplates(saved: Saved): string {
  return JSON.stringify({ version: 1, templates: [...saved.templates, ...saved.others] });
}

export class TemplateStore {
  /** One change at a time, so two quick ones can't write over each other. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly files: TemplateFiles) {}

  async list(): Promise<Template[]> {
    await this.queue;
    return (parseTemplates(await this.files.load()) ?? { templates: [] }).templates;
  }

  add(template: Omit<Template, "id">): Promise<Template[]> {
    const id = `yours-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    return this.change((list) => [...list, { ...template, id }]);
  }

  rename(id: string, name: string): Promise<Template[]> {
    return this.change((list) => list.map((t) => (t.id === id && name.trim() !== "" ? { ...t, name: name.trim() } : t)));
  }

  remove(id: string): Promise<Template[]> {
    return this.change((list) => list.filter((t) => t.id !== id));
  }

  /** Put a removed one back where it was (undo). */
  insertAt(index: number, template: Template): Promise<Template[]> {
    return this.change((list) =>
      list.some((t) => t.id === template.id) ? list : [...list.slice(0, index), template, ...list.slice(index)],
    );
  }

  private change(edit: (list: Template[]) => Template[]): Promise<Template[]> {
    const done = this.queue.then(async () => {
      const text = await this.files.load();
      let saved = parseTemplates(text);
      if (!saved) {
        await this.files.setAside(text ?? "");
        saved = { templates: [], others: [] };
      }
      const templates = edit(saved.templates);
      await this.files.save(serializeTemplates({ ...saved, templates }));
      return templates;
    });
    // A failed change is the caller's to report; the next one still runs.
    this.queue = done.catch(() => undefined);
    return done;
  }
}
