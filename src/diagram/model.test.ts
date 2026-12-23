import { describe, expect, it } from "vitest";
import { DEFAULT_HEIGHT, DEFAULT_WIDTH, readDiagram } from "./model";

describe("readDiagram", () => {
  it("gives an empty diagram for nothing or nonsense", () => {
    for (const bad of [undefined, null, 3, "x", { items: "no", height: "tall", width: NaN }]) {
      expect(readDiagram(bad)).toEqual({ items: [], height: DEFAULT_HEIGHT, width: DEFAULT_WIDTH });
    }
  });
  it("fills in missing values, drops unknown kinds and repeated ids", () => {
    const d = readDiagram({
      items: [null, { type: "hexagon" }, { type: "rect", id: "a", x: Infinity, color: "pink" }, { type: "dot", id: "a" }],
      height: 99,
    });
    expect(d.items).toHaveLength(2);
    expect(d.items[0]).toMatchObject({ id: "a", x: 0, w: 96, color: "blue", fill: true, label: "" });
    expect(d.items[1].id).not.toBe("a");
    expect(d.height).toBe(9);
  });
  it("drops glue that points at no shape", () => {
    const d = readDiagram({ items: [{ type: "arrow", a: { x: 1, y: 2, glue: "gone" }, b: null }] });
    expect(d.items[0]).toMatchObject({ a: { x: 1, y: 2 }, b: { x: 0, y: 0 } });
    expect((d.items[0] as { a: { glue?: string } }).a.glue).toBeUndefined();
  });
});
