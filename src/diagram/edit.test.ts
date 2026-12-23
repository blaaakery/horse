import { describe, expect, it } from "vitest";
import { hitTest, initialState, keyPress, pointerDown, pointerMove, pointerUp, runCommand, type EditState, type Mods, type Result } from "./edit";
import { emptyDiagram, isLine, isShape, readDiagram, type Diagram, type Line, type Shape } from "./model";
import type { Point } from "./geometry";

const box = { id: "r", type: "rect", x: 80, y: 80, w: 96, h: 56 };
const oval = { id: "o", type: "ellipse", x: 320, y: 80, w: 96, h: 56 };
const two = () => readDiagram({ items: [box, oval] });

function drag(state: EditState, d: Diagram, from: Point, to: Point, mods: Mods = {}): Result {
  const down = pointerDown(state, d, from, mods);
  const moved = pointerMove(down.state, d, to, mods);
  return pointerUp(moved.state, d);
}
const withTool = (tool: EditState["tool"]): EditState => ({ ...initialState, tool });
const picked = (...selection: string[]): EditState => ({ ...initialState, selection });
const shape = (d: Diagram, i = 0) => d.items.filter(isShape)[i] as Shape;
const lines = (d: Diagram) => d.items.filter(isLine) as Line[];

describe("drawing", () => {
  it("commits once, on release, and goes back to the pointer with the new shape picked", () => {
    const d = emptyDiagram();
    const down = pointerDown(withTool("rect"), d, { x: 81, y: 79 });
    const moved = pointerMove(down.state, d, { x: 175, y: 137 });
    expect(down.commit ?? moved.commit).toBeUndefined();
    const up = pointerUp(moved.state, d);
    expect(shape(up.commit!)).toMatchObject({ x: 80, y: 80, w: 96, h: 56 });
    expect(up.state).toMatchObject({ tool: "select", selection: [shape(up.commit!).id], preview: null });
  });
  it("a click drops a default shape; a click with a line tool draws nothing", () => {
    const click = (tool: EditState["tool"]) => drag(withTool(tool), emptyDiagram(), { x: 200, y: 120 }, { x: 200, y: 120 });
    expect(shape(click("ellipse").commit!)).toMatchObject({ w: 96, h: 56 });
    expect(click("arrow").commit).toBeUndefined();
    expect(click("text").editLabel).toBeDefined();
  });
  it("glues a line's ends to the shapes it joins", () => {
    const r = drag(withTool("arrow"), two(), { x: 120, y: 100 }, { x: 360, y: 100 });
    expect(lines(r.commit!)[0]).toMatchObject({ a: { glue: "r", x: 176, y: 108 }, b: { glue: "o", x: 320, y: 108 } });
  });
  it("Option draws free of glue and grid", () => {
    const r = drag(withTool("line"), two(), { x: 121, y: 101 }, { x: 361, y: 103 }, { alt: true });
    expect(lines(r.commit!)[0]).toMatchObject({ a: { x: 121, y: 101 }, b: { x: 361, y: 103 } });
    expect(lines(r.commit!)[0].a.glue).toBeUndefined();
  });
  it("grows the diagram when something is drawn below it", () => {
    const r = drag(withTool("rect"), emptyDiagram(), { x: 80, y: 200 }, { x: 160, y: 320 });
    expect(r.commit!.height).toBeGreaterThan(3);
  });
});

describe("selecting and moving", () => {
  it("finds handles of the one selected shape first", () => {
    expect(hitTest(two(), ["r"], { x: 176, y: 136 })).toEqual({ kind: "handle", id: "r", handle: 4 });
    expect(hitTest(two(), [], { x: 176, y: 136 })).toEqual({ kind: "item", id: "r" });
  });
  it("marquee takes what it surrounds; Shift-click adds and removes", () => {
    const r = drag(initialState, two(), { x: 10, y: 10 }, { x: 500, y: 200 });
    expect(r.state.selection).toEqual(["r", "o"]);
    expect(pointerDown(picked("r"), two(), { x: 360, y: 100 }, { shift: true }).state.selection).toEqual(["r", "o"]);
    expect(pointerDown(picked("r", "o"), two(), { x: 360, y: 100 }, { shift: true }).state.selection).toEqual(["r"]);
  });
  it("a click without a drag saves nothing", () => {
    expect(drag(initialState, two(), { x: 120, y: 100 }, { x: 121, y: 100 }).commit).toBeUndefined();
  });
  it("moves, snapping to the other shape's edge", () => {
    const r = drag(initialState, two(), { x: 120, y: 100 }, { x: 200, y: 103 });
    expect(shape(r.commit!)).toMatchObject({ x: 160, y: 80 });
  });
  it("resizes from a handle without turning inside out", () => {
    const r = drag(picked("r"), two(), { x: 176, y: 136 }, { x: 0, y: 0 });
    expect(shape(r.commit!)).toMatchObject({ x: 80, y: 80, w: 8, h: 8 });
  });
});

describe("keys", () => {
  const press = (s: EditState, d: Diagram, key: string, more: object = {}) => keyPress(s, d, { key, ...more });

  it("Esc backs out one level at a time", () => {
    let r = press({ ...picked("r"), tool: "rect" }, two(), "Escape");
    expect(r.state).toMatchObject({ tool: "select", selection: ["r"] });
    r = press(r.state, two(), "Escape");
    expect(r.state.selection).toEqual([]);
    expect(press(r.state, two(), "Escape").exit).toBe(true);
  });
  it("nudges by 1, or 10 with Shift, and repeats join one undo step", () => {
    expect(shape(press(picked("r"), two(), "ArrowRight").commit!).x).toBe(81);
    const r = press(picked("r"), two(), "ArrowDown", { shift: true, repeat: true });
    expect(shape(r.commit!).y).toBe(90);
    expect(r.merge).toBe(true);
  });
  it("typing starts a label, but tool letters stay tools", () => {
    expect(press(picked("r"), two(), "m").editLabel).toEqual({ id: "r", seed: "m" });
    expect(press(picked("r"), two(), "R").editLabel).toEqual({ id: "r", seed: "R" });
    expect(press(picked("r"), two(), "o").state.tool).toBe("ellipse");
    expect(press(picked("r"), two(), "$").editLabel?.seed).toBe("$");
  });
  it("a line tool's key joins two picked shapes", () => {
    const r = press(picked("r", "o"), two(), "a");
    expect(lines(r.commit!)[0]).toMatchObject({ a: { glue: "r" }, b: { glue: "o" } });
  });
  it("Enter places the chosen shape without the mouse, and Tab walks the items", () => {
    expect(press(withTool("rect"), emptyDiagram(), "Enter").commit!.items).toHaveLength(1);
    expect(press(initialState, two(), "Tab").state.selection).toEqual(["r"]);
    expect(press(picked("o"), two(), "Tab").used).toBeUndefined(); // on to the tool strip
  });
  it("copies with glue between the copies, and pastes beside the originals", () => {
    const joined = press(picked("r", "o"), two(), "a").commit!;
    const all = press(initialState, joined, "a", { meta: true }).state;
    const copied = press(all, joined, "c", { meta: true }).clipboard!;
    const r = press(all, joined, "v", { meta: true });
    const pasted = keyPress(all, joined, { key: "v", meta: true }, copied).commit!;
    expect(r.commit).toBeUndefined(); // nothing on the clipboard
    expect(pasted.items).toHaveLength(6);
    const copy = lines(pasted)[1];
    expect(copy.a.glue).toBe(shape(pasted, 2).id);
    expect(shape(pasted, 2).x).toBe(96);
  });
});

describe("commands", () => {
  it("delete leaves lines where they were, unstuck", () => {
    const joined = keyPress(picked("r", "o"), two(), { key: "a" }).commit!;
    const after = runCommand(picked("r"), joined, "delete").commit!;
    expect(after.items.map((i) => i.id)[0]).toBe("o");
    expect(lines(after)[0].a).toEqual({ x: 176, y: 108 });
  });
  it("front, back, color, dashed, fill", () => {
    expect(runCommand(picked("r"), two(), "front").commit!.items[1].id).toBe("r");
    expect(runCommand(picked("o"), two(), "back").commit!.items[0].id).toBe("o");
    expect(runCommand(picked("r"), two(), "color").commit!.items[0].color).toBe("l1");
    expect(runCommand(picked("r"), two(), "dashed").commit!.items[0].dashed).toBe(true);
    expect(shape(runCommand(picked("r"), two(), "fill").commit!).fill).toBe(false);
    expect(runCommand(initialState, two(), "delete").commit).toBeUndefined();
  });
});

describe("forces", () => {
  const body = () => readDiagram({ items: [{ ...box, x: 200, y: 112 }], height: 4 });
  const addThree = () => {
    let d = body();
    for (let i = 0; i < 3; i++) d = runCommand(picked("r"), d, "force").commit!;
    return d;
  };

  it("go down, up, then right, each starting on the body's edge", () => {
    const [down, up, right] = lines(addThree());
    expect(down).toMatchObject({ a: { glue: "r", x: 248, y: 168 }, b: { x: 248, y: 240 }, attached: true });
    expect(up.b).toEqual({ x: 248, y: 40 });
    expect(right.b).toEqual({ x: 368, y: 140 });
  });
  it("ask for a label at once", () => {
    const r = runCommand(picked("r"), body(), "force");
    expect(r.editLabel).toEqual({ id: lines(r.commit!)[0].id });
  });
  it("travel with their body, and stay on it when resized", () => {
    const d = addThree();
    const moved = keyPress(picked("r"), d, { key: "ArrowRight", shift: true }).commit!;
    expect(lines(moved)[0].b).toEqual({ x: 258, y: 240 });
    const bigger = drag(picked("r"), d, { x: 296, y: 140 }, { x: 328, y: 140 }).commit!;
    expect(lines(bigger)[2].a.x).toBe(shape(bigger).x + shape(bigger).w);
    expect(lines(bigger)[2].b.x - lines(bigger)[2].a.x).toBeCloseTo(72);
  });
  it("nudged on their own, only the tip moves; Option and an arrow aims them", () => {
    const d = addThree();
    const [down] = lines(d);
    const nudged = keyPress(picked(down.id), d, { key: "ArrowRight", shift: true }).commit!;
    expect(lines(nudged)[0]).toMatchObject({ a: { glue: "r" }, b: { x: 258, y: 240 } });
    const aimed = keyPress(picked(down.id), d, { key: "ArrowLeft", alt: true }).commit!;
    expect(lines(aimed)[0]).toMatchObject({ a: { glue: "r", x: 200, y: 140 }, b: { x: 128, y: 140 } });
  });
});
