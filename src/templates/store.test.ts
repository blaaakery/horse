import { describe, expect, it } from "vitest";
import { parseTemplates, TemplateStore, type TemplateFiles } from "./store";

function memory(initial: string | null = null) {
  const state = { text: initial, aside: [] as string[], full: false };
  const files: TemplateFiles = {
    load: async () => state.text,
    save: async (text) => {
      if (state.full) throw new Error("full");
      state.text = text;
    },
    setAside: async (text) => void state.aside.push(text),
  };
  return { state, store: new TemplateStore(files) };
}

const one = { name: "Sheet", description: "Mine", content: { type: "doc", content: [{ type: "paragraph" }] }, symbols: [] };

describe("your templates", () => {
  it("adds, renames, removes and puts back", async () => {
    const { store } = memory();
    const [first] = await store.add(one);
    await store.add({ ...one, name: "Second" });
    await store.rename(first!.id, "  Renamed ");
    expect((await store.list()).map((t) => t.name)).toEqual(["Renamed", "Second"]);
    const gone = (await store.list())[0]!;
    await store.remove(gone.id);
    expect((await store.list()).map((t) => t.name)).toEqual(["Second"]);
    await store.insertAt(0, gone);
    expect((await store.list()).map((t) => t.name)).toEqual(["Renamed", "Second"]);
  });

  it("keeps both when two are saved at once", async () => {
    const { store } = memory();
    await Promise.all([store.add(one), store.add({ ...one, name: "Second" })]);
    expect(await store.list()).toHaveLength(2);
  });

  it("writes back entries it doesn't understand", async () => {
    const odd = { id: "future", kind: "something new" };
    const { store, state } = memory(JSON.stringify({ templates: [odd] }));
    expect(await store.list()).toEqual([]);
    await store.add(one);
    expect(state.text).toContain("something new");
  });

  it("puts a damaged file aside before writing over it", async () => {
    const { store, state } = memory("{ half a fi");
    expect(await store.list()).toEqual([]);
    await store.add(one);
    expect(state.aside).toEqual(["{ half a fi"]);
  });

  it("reports a failed save and carries on", async () => {
    const { store, state } = memory();
    state.full = true;
    await expect(store.add(one)).rejects.toThrow("full");
    state.full = false;
    expect(await store.add(one)).toHaveLength(1);
  });

  it("tolerates missing and wrong values", () => {
    const saved = parseTemplates(
      JSON.stringify({ templates: [{ id: "a", content: { type: "doc" }, name: 3, symbols: [{ name: 1 }] }, null] }),
    )!;
    expect(saved.templates).toEqual([{ id: "a", name: "Untitled", description: "", content: { type: "doc" }, symbols: [] }]);
    expect(saved.others).toEqual([null]);
  });
});
