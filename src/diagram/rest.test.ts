import { describe, expect, it } from "vitest";
import { initialState, keyPress, pointerDown, pointerMove, pointerUp, runCommand, type EditState } from "./edit";
import { add, center, inShape, itemBox, length, lineEnds, middle, outline, sub, type Point } from "./geometry";
import { isLine, isShape, readDiagram, type Diagram, type Line, type Shape } from "./model";
import { applySnap, buttonSpot, snapOffer, squareOff, tilt } from "./rest";
import { diagramToSvg } from "./svg";
import { diagramToTikz } from "./tikz";

/** Downhill to the right, a 3-4-5 slope: its angle is about 36.87°. */
const slope = { id: "s", type: "line", a: { x: 100, y: 100 }, b: { x: 340, y: 280 } };
const SLOPE = (Math.atan2(180, 240) * 180) / Math.PI;
const box = { id: "r", type: "rect", x: 200, y: 90, w: 60, h: 40 };
const picked = (...selection: string[]): EditState => ({ ...initialState, selection });
const make = (...items: object[]) => readDiagram({ items, height: 5 });
const shape = (d: Diagram, id = "r") => d.items.find((i) => i.id === id && isShape(i)) as Shape;

/** How far a point is from the endless line through a and b; the sign says which side. */
const off = (p: Point, a: Point, b: Point) => {
  const d = sub(b, a);
  return (d.x * (p.y - a.y) - d.y * (p.x - a.x)) / length(d);
};
/** Two corners on the line, the other two a full height away. */
function expectResting(s: Shape, a: Point, b: Point, height: number) {
  const gaps = outline(s)!.map((p) => Math.abs(off(p, a, b))).sort((x, y) => x - y);
  expect(gaps[0]).toBeCloseTo(0, 1);
  expect(gaps[1]).toBeCloseTo(0, 1);
  expect(gaps[2]).toBeCloseTo(height, 1);
  expect(gaps[3]).toBeCloseTo(height, 1);
}

describe("snapping a box onto a slanted line", () => {
  it("turns it parallel, touching, on the side it was on", () => {
    for (const y of [90, 230]) {
      const d = make(slope, { ...box, x: y === 90 ? 200 : 190, y });
      const before = off(center(shape(d)), slope.a, slope.b);
      const r = runCommand(picked("r"), d, "snap").commit!;
      expect(shape(r).angle).toBeCloseTo(SLOPE, 1);
      expectResting(shape(r), slope.a, slope.b, 40);
      expect(Math.sign(off(center(shape(r)), slope.a, slope.b))).toBe(Math.sign(before));
    }
  });
  it("works the same whichever way the line was drawn, and for arrows", () => {
    const d = make({ ...slope, type: "arrow", a: slope.b, b: slope.a }, box);
    const same = applySnap(make(slope, box), snapOffer(make(slope, box), ["r"])!);
    expect(applySnap(d, snapOffer(d, ["r"])!).items[1]).toEqual(same.items[1]);
  });
  it("is offered from the box, the line, or both, but not for other things", () => {
    const d = make(slope, box, { id: "o", type: "ellipse", x: 500, y: 10 });
    for (const sel of [["r"], ["s"], ["r", "s"]]) expect(snapOffer(d, sel)?.id).toBe("r");
    for (const sel of [[], ["o"], ["r", "o"], ["r", "s", "o"]]) expect(snapOffer(d, sel)).toBeNull();
  });
  it("isn't offered for level, upright, curved or distant lines", () => {
    const near = { x: 190, y: 140 };
    expect(snapOffer(make({ ...slope, a: near, b: { x: 300, y: 140 } }, box), ["r"])).toBeNull();
    expect(snapOffer(make({ ...slope, a: near, b: { x: 190, y: 40 } }, box), ["r"])).toBeNull();
    expect(snapOffer(make({ ...slope, type: "curve", bend: 20 }, box), ["r"])).toBeNull();
    expect(snapOffer(make(slope, { ...box, x: 420, y: 20 }), ["r"])).toBeNull();
  });
  it("stops being offered once it rests, and the same command puts it straight", () => {
    const d = runCommand(picked("r"), make(slope, box), "snap").commit!;
    expect(snapOffer(d, ["r"])).toBeNull();
    const back = runCommand(picked("r"), d, "snap").commit!;
    expect(shape(back).angle).toBeUndefined();
  });
  it("ignores the box's own force arrows", () => {
    const own = { id: "f", type: "arrow", attached: true, a: { x: 230, y: 110, glue: "r" }, b: { x: 290, y: 170 } };
    expect(snapOffer(make(box, own), ["r"])).toBeNull();
  });
  it("carries its forces along, still touching the box", () => {
    const d = runCommand(picked("r"), make(slope, box), "force").commit!;
    const after = applySnap(d, snapOffer(d, ["r"])!);
    const force = after.items.find((i) => isLine(i) && i.attached) as Line;
    const e = lineEnds(after, force);
    expect(inShape(e.a, shape(after), 0.1)).toBe(true);
    expect(e.b.x).toBeCloseTo(e.a.x, 0); // gravity still points straight down
    expect(e.b.y - e.a.y).toBeCloseTo(72, 0);
  });
  it("rests on a polygon's slope from outside, even if it overlapped", () => {
    const ramp = { id: "p", type: "polygon", x: 100, y: 100, w: 240, h: 180, points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }] };
    const d = make(ramp, { ...box, x: 180, y: 150 });
    const after = applySnap(d, snapOffer(d, ["r"])!);
    expectResting(shape(after), slope.a, slope.b, 40);
    expect(off(center(shape(after)), slope.a, slope.b)).toBeLessThan(0); // above it
  });
  it("puts the button in the drawing, clear of the box", () => {
    const d = make({ ...box, x: 2, y: 2 });
    const p = buttonSpot(d, "r", 624, 240);
    expect(p.x).toBeGreaterThan(36);
    expect(p.y).toBeGreaterThanOrEqual(10);
    expect(inShape(p, shape(d))).toBe(false);
  });
  it("reads half a turn as no turn", () => {
    expect([0, 90, 170, 180, -190].map(tilt)).toEqual([0, 90, -10, 0, -10]);
  });
});

describe("tilted boxes", () => {
  const d = make({ ...box, angle: 30 });
  it("are hit, measured and joined where they're drawn", () => {
    expect(inShape({ x: 202, y: 92 }, shape(d))).toBe(false); // the old corner
    expect(inShape(outline(shape(d))![0]!, shape(d), 0.1)).toBe(true);
    expect(itemBox(d, shape(d)).w).toBeCloseTo(60 * Math.cos(Math.PI / 6) + 40 * 0.5);
  });
  it("resize along their own sides, with the far side staying put", () => {
    const right = { x: 230 + 30 * Math.cos(Math.PI / 6), y: 110 + 15 };
    const to = { x: right.x + 20 * Math.cos(Math.PI / 6), y: right.y + 10 };
    const down = pointerDown(picked("r"), d, right);
    const after = pointerUp(pointerMove(down.state, d, to).state, d).commit!;
    expect(shape(after).w).toBeCloseTo(80);
    expect(shape(after).h).toBeCloseTo(40);
    const [was, now] = [d, after].map((q) => outline(shape(q))![0]!);
    expect(now!.x).toBeCloseTo(was!.x);
    expect(now!.y).toBeCloseTo(was!.y);
  });
  it("go out turned in Word and LaTeX", () => {
    const attrs = { items: [{ ...box, angle: 30 }] };
    expect(diagramToSvg(attrs)).toContain("<polygon");
    expect(diagramToTikz(attrs, { text: String, math: String })).toMatch(/-- cycle;/);
  });
});

describe("polygons", () => {
  const tool: EditState = { ...initialState, tool: "polygon" };
  const click = (s: EditState, d: Diagram, x: number, y: number) => {
    const down = pointerDown(pointerMove(s, d, { x, y }).state, d, { x, y });
    return down.commit ? down : { ...down, state: pointerUp(down.state, d).state };
  };
  const three = () => {
    const d = make();
    return [[80, 160], [240, 160], [240, 64]].reduce((s, [x, y]) => click(s, d, x!, y!).state, tool);
  };

  it("are clicked out corner by corner, and close on the first corner", () => {
    const r = click(three(), make(), 82, 158);
    const p = r.commit!.items[0] as Shape;
    expect(p).toMatchObject({ type: "polygon", x: 80, y: 64, w: 160, h: 96, fill: true });
    expect(outline(p)).toEqual([{ x: 80, y: 160 }, { x: 240, y: 160 }, { x: 240, y: 64 }]);
    expect(r.state).toMatchObject({ tool: "select", selection: [p.id], gesture: null });
  });
  it("close with Enter or a double-click; Delete takes a corner back; Esc drops it", () => {
    const d = make();
    expect(keyPress(three(), d, { key: "Enter" }).commit!.items).toHaveLength(1);
    expect(click(three(), d, 240, 64).commit!.items).toHaveLength(1);
    const two = keyPress(three(), d, { key: "Backspace" });
    expect(two.commit).toBeUndefined();
    expect(two.state.gesture).toMatchObject({ kind: "polygon", points: [{ x: 80, y: 160 }, { x: 240, y: 160 }] });
    expect(keyPress(two.state, d, { key: "Enter" }).commit).toBeUndefined();
    expect(keyPress(three(), d, { key: "Escape" })).toMatchObject({ state: { gesture: null } });
  });
  it("Enter without clicking places a ramp", () => {
    expect((keyPress(tool, make(), { key: "Enter" }).commit!.items[0] as Shape).points).toHaveLength(3);
  });
  it("change shape by dragging a corner; the others stay", () => {
    const d = click(three(), make(), 80, 160).commit!;
    const id = d.items[0]!.id;
    const down = pointerDown(picked(id), d, { x: 240, y: 64 });
    const after = pointerUp(pointerMove(down.state, d, { x: 200, y: 32 }).state, d).commit!;
    const corners = outline(after.items[0] as Shape)!;
    expect(corners[2]).toEqual({ x: 200, y: 32 });
    expect(corners[0]!.x).toBeCloseTo(80);
    expect(corners[0]!.y).toBeCloseTo(160);
  });
  it("have a middle inside them, even when they bend round it", () => {
    const ell = [[0, 0], [1, 0], [1, 0.2], [0.2, 0.2], [0.2, 1], [0, 1]].map(([x, y]) => ({ x, y }));
    const p = shape(make({ id: "r", type: "polygon", x: 0, y: 0, w: 200, h: 200, points: ell }));
    expect(inShape(middle(p), p)).toBe(true);
    expect(inShape({ x: 150, y: 150 }, p)).toBe(false);
  });
  it("are read carefully: too few corners is no polygon, and only boxes tilt", () => {
    expect(make({ type: "polygon", points: [{ x: 0, y: 0 }] }).items).toHaveLength(0);
    const d = make({ id: "r", type: "polygon", points: [{ x: 0, y: "?" }, { x: 9, y: 0 }, { x: 1, y: 1 }], angle: 20 });
    expect(shape(d).points).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]);
    expect(shape(d).angle).toBeUndefined();
  });
});

describe("forces square to a tilted box", () => {
  // 30° clockwise about (230, 110): "up" out of its top is (sin 30°, -cos 30°).
  const d = make({ ...box, angle: 30 });
  const out = { x: 0.5, y: -Math.cos(Math.PI / 6) };
  const from = (away: number, aside: number) => ({ x: 230 + out.x * away - out.y * aside, y: 110 + out.y * away + out.x * aside });
  const draw = (to: Point, mods = {}) => {
    const down = pointerDown({ ...initialState, tool: "arrow" }, d, { x: 230, y: 110 }, mods);
    return pointerMove(down.state, d, to, mods).state;
  };
  const askew = (e: { a: Point; b: Point }) => Math.abs(off(e.b, e.a, { x: e.a.x + out.x, y: e.a.y + out.y }));
  const ends = (s: EditState) => lineEnds(s.preview!, s.preview!.items.find(isLine) as Line);

  it("snap when drawn nearly square, in grid steps of length, and say so", () => {
    const s = draw(from(82, 9));
    expect(s.square).not.toBeNull();
    expect(askew(ends(s))).toBeCloseTo(0, 1);
    expect(length(sub(ends(s).b, ends(s).a))).toBeCloseTo(64, 1); // 82 less half the box, to the grid
    expect(pointerUp(s, d).state.square).toBeNull();
  });
  it("don't when further off, or with Option or Shift", () => {
    expect(draw(from(82, 20)).square).toBeNull();
    expect(draw(from(82, 9), { shift: true }).square).toBeNull();
    const down = pointerDown({ ...initialState, tool: "arrow" }, d, { x: 230, y: 110 });
    expect(pointerMove(down.state, d, from(82, 9), { alt: true }).state.square).toBeNull();
  });
  it("snap to every side, but a straight box is left to the usual guides", () => {
    for (const quarter of [0, 90, 180, 270]) {
      const r = ((30 + quarter) * Math.PI) / 180;
      expect(draw({ x: 230 + 90 * Math.cos(r), y: 110 + 90 * Math.sin(r) }).square).not.toBeNull();
    }
    expect(squareOff(make(box), "r", { x: 230, y: 30 })).toBeNull();
  });
  it("snap when a force is dragged by its tip or its middle, even over the ramp", () => {
    const under = { id: "p", type: "polygon", x: 60, y: 100, w: 400, h: 230, points: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }] };
    const on = make(under, { ...box, angle: 30 });
    const forced = runCommand(picked("r"), on, "force").commit!;
    const force = forced.items.find(isLine) as Line;
    const goal = from(-82, 5); // into the ramp, square to the slope
    const e = lineEnds(forced, force);
    for (const grab of [e.b, { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }]) {
      const to = add(grab, sub(goal, e.b));
      const s = pointerMove(pointerDown(picked(force.id), forced, grab).state, forced, to).state;
      expect(s.square).not.toBeNull();
      expect(askew(ends(s))).toBeCloseTo(0, 1);
      const saved = pointerUp(s, forced).commit!.items.find(isLine) as Line;
      expect(saved).toMatchObject({ attached: true, a: { glue: "r" } });
      expect(saved.b.glue).toBeUndefined();
    }
  });
});
