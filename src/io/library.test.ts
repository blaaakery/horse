import type { JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { filterCards, loadCards, previewOf, sortCards, type NoteCard } from "./library";
import { newMeta, writeHorseNote } from "./horseNote";

const p = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const t = (text: string): JSONContent => ({ type: "text", text });
const m = (latex: string): JSONContent => ({ type: "inlineMath", attrs: { latex } });
const doc = (...content: JSONContent[]): JSONContent => ({ type: "doc", content });

describe("previewOf", () => {
  it("takes the text lines, skipping empty paragraphs", () => {
    const r = previewOf(doc(p(t("Kepler")), { type: "paragraph" }, p(t("Orbits"))));
    expect(r.lines).toEqual([["Kepler"], ["Orbits"]]);
  });

  it("keeps only the first few lines", () => {
    const many = Array.from({ length: 9 }, (_, i) => p(t(`line ${i}`)));
    expect(previewOf(doc(...many)).lines).toHaveLength(5);
  });

  it("keeps an inline formula as its own piece, so it can be typeset in place", () => {
    const r = previewOf(doc(p(t("Energy "), m("E=mc^2"), t(" is conserved"))));
    expect(r.lines).toEqual([["Energy ", { latex: "E=mc^2" }, " is conserved"]]);
  });

  it("shows a formula below the lines only when no line already shows it", () => {
    const withBoth = previewOf(
      doc(p(t("Energy "), m("E=mc^2")), { type: "displayMath", attrs: { latex: "\\int x" } }),
    );
    expect(withBoth.math).toBe("\\int x"); // the inline one is already in its line
    expect(previewOf(doc(p(t("Energy "), m("E=mc^2")))).math).toBe("");
  });

  it("shows a formula that is hidden past the preview lines", () => {
    const many = Array.from({ length: 7 }, (_, i) => p(t(`line ${i}`)));
    expect(previewOf(doc(...many, p(m("a^2")))).math).toBe("a^2");
  });

  it("has no formula when there is none", () => {
    expect(previewOf(doc(p(t("hi")))).math).toBe("");
  });

  it("looks inside lists and quotes", () => {
    const r = previewOf(
      doc({ type: "bulletList", content: [{ type: "listItem", content: [p(t("item one"))] }] }),
    );
    expect(r.lines).toEqual([["item one"]]);
  });

  it("searchText holds all the text and formulas in lower case, even past the preview", () => {
    const many = Array.from({ length: 8 }, (_, i) => p(t(`Line ${i}`)));
    const r = previewOf(doc(...many, p(m("\\Delta V"))));
    expect(r.searchText).toContain("line 7");
    expect(r.searchText).toContain("\\delta v");
  });
});

const card = (name: string, modified: string, searchText = ""): NoteCard => ({
  path: `/n/${name}.horse`,
  name,
  stall: "n",
  modified,
  lines: [],
  math: "",
  searchText,
});

describe("sortCards", () => {
  const list = [card("b", "2026-01-02"), card("a", "2026-01-03"), card("c", "2026-01-01")];

  it("puts the most recently modified first", () => {
    expect(sortCards(list, "modified").map((c) => c.name)).toEqual(["a", "b", "c"]);
  });

  it("sorts by name A to Z", () => {
    expect(sortCards(list, "name").map((c) => c.name)).toEqual(["a", "b", "c"]);
    expect(sortCards([card("b", "1"), card("A", "1")], "name").map((c) => c.name)).toEqual(["A", "b"]);
  });

  it("leaves the original list alone", () => {
    sortCards(list, "name");
    expect(list.map((c) => c.name)).toEqual(["b", "a", "c"]);
  });
});

describe("filterCards", () => {
  const list = [card("Orbits", "1", "kepler law"), card("Stars", "1", "luminosity")];

  it("shows everything for an empty search", () => {
    expect(filterCards(list, "  ")).toBe(list);
  });

  it("matches the name or the text, ignoring case", () => {
    expect(filterCards(list, "ORBIT").map((c) => c.name)).toEqual(["Orbits"]);
    expect(filterCards(list, "lumin").map((c) => c.name)).toEqual(["Stars"]);
  });

  it("needs every word to match", () => {
    expect(filterCards(list, "orbits kepler")).toHaveLength(1);
    expect(filterCards(list, "orbits luminosity")).toHaveLength(0);
  });
});

describe("loadCards", () => {
  const bytes = (text: string, modified: string) =>
    writeHorseNote(
      { content: doc(p(t(text))), meta: { ...newMeta("x", "Notes", new Date(modified)), modified }, extras: {} },
      "horse 0.1.0",
    );

  it("reads each note into a card with its folder and name", async () => {
    const disk = new Map([["/home/horse/Astronomy/Orbits.horse", bytes("Kepler", "2026-12-11T10:00:00.000Z")]]);
    const { cards, failed } = await loadCards(
      { read: (path) => Promise.resolve(disk.get(path)!) },
      ["/home/horse/Astronomy/Orbits.horse"],
    );
    expect(failed).toEqual([]);
    expect(cards).toEqual([
      expect.objectContaining({ name: "Orbits", stall: "Astronomy", lines: [["Kepler"]], modified: "2026-12-11T10:00:00.000Z" }),
    ]);
  });

  it("skips a note it can't read and reports it, without losing the others", async () => {
    const disk = new Map([["/a/Good.horse", bytes("ok", "2026-01-01T00:00:00.000Z")], ["/a/Bad.horse", new Uint8Array([1, 2])]]);
    const { cards, failed } = await loadCards(
      { read: (path) => (disk.has(path) ? Promise.resolve(disk.get(path)!) : Promise.reject(new Error("gone"))) },
      ["/a/Good.horse", "/a/Bad.horse", "/a/Missing.horse"],
    );
    expect(cards.map((c) => c.name)).toEqual(["Good"]);
    expect(failed.sort()).toEqual(["/a/Bad.horse", "/a/Missing.horse"]);
  });
});
