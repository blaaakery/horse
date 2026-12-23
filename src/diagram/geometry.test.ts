import { describe, expect, it } from "vitest";
import { arrowHead, glueTargetAt, itemAt, labelSpot, lineEnds, outlinePoint, pointAt } from "./geometry";
import { readDiagram, type Line, type Shape } from "./model";
import { snapAngle, snapBox, snapPoint } from "./snap";

const rect = { id: "r", type: "rect", x: 0, y: 0, w: 100, h: 40 };
const oval = { id: "o", type: "ellipse", x: 200, y: 0, w: 100, h: 40 };
const arrow = { id: "a", type: "arrow", a: { x: 0, y: 0, glue: "r" }, b: { x: 0, y: 0, glue: "o" } };

describe("outlines and glue", () => {
  const d = readDiagram({ items: [rect, oval, arrow] });
  const line = d.items[2] as Line;

  it("meets a box and an ellipse on their edges, not their centers", () => {
    const e = lineEnds(d, line);
    expect(e.a).toEqual({ x: 100, y: 20 });
    expect(e.b).toEqual({ x: 200, y: 20 });
    expect(outlinePoint(d.items[0] as Shape, { x: 50, y: 500 })).toEqual({ x: 50, y: 40 });
    const corner = outlinePoint(d.items[1] as Shape, { x: 350, y: 40 });
    expect(((corner.x - 250) / 50) ** 2 + ((corner.y - 20) / 20) ** 2).toBeCloseTo(1);
  });
  it("finds the topmost thing and what a line end would stick to", () => {
    expect(itemAt(d, { x: 150, y: 22 })?.id).toBe("a");
    expect(itemAt(d, { x: 10, y: 10 })?.id).toBe("r");
    expect(itemAt(d, { x: 150, y: 90 })).toBeNull();
    expect(glueTargetAt(d, { x: 104, y: 20 })?.id).toBe("r");
    expect(glueTargetAt(d, { x: 104, y: 20 }, "r")).toBeNull();
  });
  it("puts a line's label beside its middle, above a level line", () => {
    const spot = labelSpot(d, line);
    expect(spot).toMatchObject({ x: 150, ax: 0, ay: -1 });
    expect(spot.y).toBeLessThan(20);
  });
  it("bends a curve so its middle is `bend` px off the chord, and aims the head along it", () => {
    const c = readDiagram({ items: [{ type: "curve", bend: 30, a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }] });
    const e = lineEnds(c, c.items[0] as Line);
    expect(pointAt(e, 0.5)).toEqual({ x: 50, y: 30 });
    const [tip, left, right] = arrowHead(e);
    expect(tip).toEqual(e.b);
    expect((left.y + right.y) / 2).toBeGreaterThan(0); // comes in from the bulge side
  });
});

describe("snapping", () => {
  it("lines up with another edge before the grid", () => {
    const targets = { xs: [101], ys: [] };
    const s = snapBox({ x: 98, y: 13, w: 40, h: 20 }, targets);
    expect(s).toEqual({ dx: 3, dy: 3, guides: [{ axis: "x", at: 101 }] });
  });
  it("uses the 8 px grid otherwise", () => {
    expect(snapPoint({ x: 13, y: 3 }, { xs: [], ys: [] }).point).toEqual({ x: 16, y: 0 });
  });
  it("turns a line to 15 degree steps", () => {
    expect(snapAngle({ x: 0, y: 0 }, { x: 100, y: 4 }).y).toBe(0);
    const p = snapAngle({ x: 0, y: 0 }, { x: 50, y: 45 });
    expect(p.x).toBeCloseTo(p.y);
  });
});
