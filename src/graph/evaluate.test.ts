import { describe, expect, it } from "vitest";
import { GraphParseError, compile, toPlottable } from "./evaluate";

const val = (latex: string, env: Record<string, number> = {}) => compile(latex).fn(env);

describe("compile: numbers and operators", () => {
  it("does arithmetic with the usual order", () => {
    expect(val("1+2\\cdot3")).toBe(7);
    expect(val("(1+2)\\times3")).toBe(9);
    expect(val("2^3^2")).toBe(512); // powers stack from the top: 2^(3^2)
    expect(val("-2^2")).toBe(-4);
    expect(val("10/4")).toBe(2.5);
    expect(val("1.5+0.25")).toBe(1.75);
  });

  it("reads MathLive's structures", () => {
    expect(val("\\frac{1}{4}")).toBe(0.25);
    expect(val("\\sqrt{16}")).toBe(4);
    expect(val("\\sqrt[3]{27}")).toBeCloseTo(3);
    expect(val("x^{2}", { x: 3 })).toBe(9);
    expect(val("\\left|x\\right|", { x: -5 })).toBe(5);
    expect(val("|x-1|", { x: -5 })).toBe(6);
  });

  it("multiplies implicitly", () => {
    expect(val("2x", { x: 4 })).toBe(8);
    expect(val("2\\pi r", { r: 1 })).toBeCloseTo(2 * Math.PI);
    expect(val("a(1-e^2)", { a: 2, e: 0.5 })).toBe(1.5);
    expect(val("3(x+1)", { x: 1 })).toBe(6);
  });

  it("applies functions, with or without brackets", () => {
    expect(val("\\sin(0)")).toBe(0);
    expect(val("\\cos\\theta", { theta: Math.PI })).toBeCloseTo(-1);
    expect(val("\\sin 2x", { x: Math.PI / 4 })).toBeCloseTo(1); // sin(2x), TeX's habit
    expect(val("1+e\\cos\\theta", { e: 0.5, theta: 0 })).toBe(1.5); // the argument stops at nothing more
    expect(val("\\sin^2x+\\cos^2x", { x: 0.7 })).toBeCloseTo(1);
    expect(val("\\ln e")).toBeCloseTo(1);
    expect(val("\\log_{2}8")).toBeCloseTo(3);
    expect(val("\\log100")).toBeCloseTo(2);
  });

  it("knows π, e, degrees and subscripted names", () => {
    expect(val("\\pi")).toBe(Math.PI);
    expect(val("e^1")).toBe(Math.E);
    expect(val("180^{\\circ}")).toBeCloseTo(Math.PI);
    expect(val("v_0+v_{max}", { v_0: 1, v_max: 2 })).toBe(3);
  });

  it("gives plain messages for what it can't read", () => {
    expect(() => compile("")).toThrow(GraphParseError);
    expect(() => compile("\\frac{1}")).toThrow(GraphParseError);
    expect(() => compile("(1+2")).toThrow(GraphParseError);
    expect(() => compile("\\int_0^1 x")).toThrow(/can't graph/);
    expect(() => compile("\\frac{\\placeholder{}}{2}")).toThrow(/empty slot/);
  });
});

describe("toPlottable", () => {
  it("reads y = f(x) as a function of x, with the other letters as sliders", () => {
    const p = toPlottable("y=ax^2+b");
    expect(p.kind).toBe("cartesian");
    expect(p.independent).toBe("x");
    expect(p.parameters).toEqual(["a", "b"]);
    expect(p.fn({ x: 2, a: 1, b: 1 })).toBe(5);
  });

  it("takes a bare expression or f(x) = … too", () => {
    expect(toPlottable("x^2").kind).toBe("cartesian");
    expect(toPlottable("f(x)=\\sin x").fn({ x: Math.PI / 2 })).toBeCloseTo(1);
  });

  it("reads r = … in θ as polar, and the orbit's e as a variable", () => {
    const p = toPlottable("r=\\frac{a(1-e^2)}{1+e\\cos\\theta}");
    expect(p.kind).toBe("polar");
    expect(p.independent).toBe("theta");
    expect(p.parameters).toEqual(["a", "e"]);
    expect(p.fn({ a: 1, e: 0, theta: 1 })).toBeCloseTo(1); // a circle when e = 0
  });

  it("keeps e as Euler's number when it's raised to a power", () => {
    const p = toPlottable("y=e^{x}");
    expect(p.parameters).toEqual([]);
    expect(p.fn({ x: 1 })).toBeCloseTo(Math.E);
  });
});
