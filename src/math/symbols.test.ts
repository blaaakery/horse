import { describe, expect, it, vi } from "vitest";
import { strToU8 } from "fflate";
import { SYMBOLS_FILE, SymbolStore, type NoteSymbol } from "./symbols";

const G: NoteSymbol = { name: "G", latex: "G", meaning: "gravitational constant", value: 6.674e-11, unit: "N m^2/kg^2" };

describe("SymbolStore", () => {
  it("round-trips through the note's file", () => {
    const a = new SymbolStore();
    a.put(G);
    const b = new SymbolStore();
    b.load({ [SYMBOLS_FILE]: a.toFile()! });
    expect(b.getSnapshot()).toEqual([G]);
  });

  it("replaces a symbol with the same name, and writes no file when empty", () => {
    const s = new SymbolStore();
    s.put(G);
    s.put({ ...G, value: 1 });
    expect(s.getSnapshot()).toHaveLength(1);
    s.remove("G");
    expect(s.toFile()).toBeNull();
  });

  it("tells edit listeners about edits, but not about loading a note", () => {
    const s = new SymbolStore();
    const edited = vi.fn();
    s.onEdit(edited);
    s.load({});
    expect(edited).not.toHaveBeenCalled();
    s.put(G);
    expect(edited).toHaveBeenCalledTimes(1);
  });

  it("skips damaged entries instead of failing", () => {
    const s = new SymbolStore();
    s.load({ [SYMBOLS_FILE]: strToU8('[{"name":"a"},{"nope":1},7,{"name":"a"}]') });
    expect(s.getSnapshot().map((x) => x.name)).toEqual(["a"]);
    s.load({ [SYMBOLS_FILE]: strToU8("not json") });
    expect(s.getSnapshot()).toEqual([]);
  });
});
