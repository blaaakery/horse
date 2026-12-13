import { describe, expect, it } from "vitest";
import spec from "../../spec/commands.json";
import { buildDictionary, searchDictionary } from "./dictionary";

const all = buildDictionary();
const codes = (id: string) => all.find((s) => s.id === id)!.entries.map((e) => e.code);

describe("the math dictionary", () => {
  it("lists every command, Greek letter, function and shortcut in spec/commands.json", () => {
    const listed = new Set(all.flatMap((s) => s.entries.map((e) => e.code)));
    const expected = [
      ...spec.commands.map((c) => c.trigger),
      ...spec.greek.letters,
      ...spec.greek.capitals,
      ...spec.functions.names,
      ...Object.keys(spec.replacements).filter((k) => k !== "$comment"),
    ];
    expect(expected.filter((c) => !listed.has(c))).toEqual([]);
  });

  it("puts structures (with slots) apart from plain symbols", () => {
    expect(codes("structures")).toContain("int");
    expect(codes("structures")).not.toContain("pm");
    expect(codes("symbols")).toContain("pm");
    expect(codes("symbols")).toContain("forall");
  });

  it("search matches the code or the name, and drops empty sections", () => {
    const found = searchDictionary(all, "union");
    expect(found.map((s) => s.id)).toEqual(["symbols"]);
    expect(found[0]!.entries.map((e) => e.code)).toEqual(["cup"]);
    expect(searchDictionary(all, "THETA").flatMap((s) => s.entries.map((e) => e.code))).toEqual(["theta", "Theta"]);
    expect(searchDictionary(all, "")).toBe(all);
  });
});
