import { describe, expect, it } from "vitest";
import { definitionOf, isPolar, parameterNames, parseAll, parseItem, type Item } from "./expression";

function item<T extends Item["type"]>(latex: string, type: T): Extract<Item, { type: T }> {
  const i = parseItem(latex);
  expect(i.type).toBe(type);
  return i as Extract<Item, { type: T }>;
}

describe("parseItem", () => {
  it("reads y = f(x), a bare expression and sliders", () => {
    const a = item("y=ax^2+b", "fx");
    expect(a.params).toEqual(["a", "b"]);
    expect(a.fn({ a: 2, b: 1 }, 3)).toBe(19);
    expect(item("x^2", "fx").fn({}, 4)).toBe(16);
  });

  it("reads a vertical line and x = g(y)", () => {
    expect(item("x=3", "fy").fn({}, 100)).toBe(3);
    expect(item("x=y^2", "fy").fn({}, 2)).toBe(4);
  });

  it("reads points", () => {
    const p = item("\\left(2,3\\right)", "points");
    expect(p.points.map((q) => [q.x({}), q.y({})])).toEqual([[2, 3]]);
    expect(item("(1,2),(a,4)", "points").params).toEqual(["a"]);
  });

  it("reads a parametric pair in t, with a range", () => {
    const p = item("\\left(\\cos t,\\sin t\\right),0<t<\\pi", "param");
    expect(p.x({}, 0)).toBe(1);
    expect(p.domain.hi!({})).toBeCloseTo(Math.PI);
    expect(p.params).toEqual([]);
  });

  it("restricts a domain after a comma, either way round", () => {
    const a = item("y=x^2,0<x<5", "fx");
    expect([a.domain.lo!({}), a.domain.hi!({})]).toEqual([0, 5]);
    expect(item("x,x\\ge-1", "fx").domain.lo!({})).toBe(-1);
    expect(item("x,2\\ge x", "fx").domain.hi!({})).toBe(2);
    expect(item("x,\\left\\{0<x\\le a\\right\\}", "fx").params).toEqual(["a"]);
  });

  it("shades inequalities", () => {
    const above = item("y>x^2", "shade");
    expect([above.of, above.above, above.strict]).toEqual(["fx", true, true]);
    const flipped = item("x^2\\ge y", "shade");
    expect([flipped.above, flipped.strict]).toEqual([false, false]);
    expect(item("x<2", "shade").of).toBe("fy");
    expect(() => parseItem("x^2+y^2<1")).toThrow(/shades/);
  });

  it("reads polar curves", () => {
    expect(item("r=1+\\cos\\theta", "polar").fn({}, 0)).toBe(2);
    expect(isPolar(parseAll(["r=2", "(1,1)"]))).toBe(true);
    expect(isPolar(parseAll(["r=2", "y=x"]))).toBe(false);
  });

  it("puts a physics formula's own letter along the bottom", () => {
    const k = item("K=\\frac{1}{2}mv^2", "fx");
    expect(k.axis).toBe("v");
    expect(k.params).toEqual(["m"]);
    expect(k.fn({ m: 2 }, 3)).toBe(9);
    expect(item("y=a", "fx").axis).toBe("x");
  });

  it("reads fractions and roots written without braces", () => {
    expect(item("\\frac12x", "fx").fn({}, 4)).toBe(2);
    expect(item("\\frac{1}x+\\sqrt4", "fx").fn({}, 2)).toBe(2.5);
  });

  it("says what's wrong in plain words", () => {
    expect(() => parseItem("x,banana")).toThrow(/range like/);
    expect(parseAll([""])[0]).toEqual({ item: null, error: null });
    expect(parseAll(["y=\\int"])[0]!.error).toMatch(/empty slot/);
  });
});

describe("f(x) across expressions", () => {
  it("is found", () => {
    expect(definitionOf("f\\left(x\\right)=x^2")?.[0]).toBe("f");
    expect(definitionOf("y=x")).toBeNull();
  });

  it("can be used by another expression, with sliders carried over", () => {
    const [, g] = parseAll(["f\\left(x\\right)=ax^2", "y=f\\left(x-1\\right)+1"]);
    expect(g!.error).toBeNull();
    const i = g!.item as Extract<Item, { type: "fx" }>;
    expect(i.fn({ a: 2 }, 3)).toBe(9);
    expect(parameterNames(parseAll(["f(x)=ax^2", "y=f(2)"]))).toEqual(["a"]);
  });

  it("stops at a definition that uses itself", () => {
    const [a] = parseAll(["f(x)=g(x)", "g(x)=f(x)"]);
    expect(a!.error).toMatch(/itself/);
  });
});

describe("a range on the other axis", () => {
  it("y = x², y < 4 hides what's above 4 and doesn't touch x", () => {
    const i = parseItem("y=x^2,y<4");
    if (i.type !== "fx") throw new Error(i.type);
    expect(i.domain).toEqual({});
    expect(i.fn({}, 1)).toBe(1);
    expect(i.fn({}, 3)).toBeNaN();
  });
  it("a range on a letter that has nothing to do with it is an error", () => {
    expect(() => parseItem("y=x^2,0<t<4")).toThrow(/range like 0 < x < 5/);
  });
  it("a formula along t takes a range on t", () => {
    const i = parseItem("v=9.8t,0<t<4");
    if (i.type !== "fx") throw new Error(i.type);
    expect(i.domain.hi!({})).toBe(4);
  });
});
