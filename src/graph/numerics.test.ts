import { describe, expect, it } from "vitest";
import { FUNCTIONS } from "./evaluate";
import { derivative, doubleFactorial, integrate } from "./numerics";

const near = (got: number, want: number) => expect(Math.abs(got - want)).toBeLessThanOrEqual(1e-7 * Math.max(Math.abs(want), 1e-300));

describe("integrate", () => {
  it("finds a narrow part of a wide range", () => {
    near(integrate((x) => Math.exp(-x), 0, 1e6), 1);
    near(integrate((x) => Math.exp(-((x - 100) ** 2)), -Infinity, Infinity), Math.sqrt(Math.PI));
    near(integrate((x) => Math.exp(-x / 1e-9), 0, Infinity), 1e-9);
    near(integrate((x) => Math.exp(-(x ** 2)), -1e5, 1e5), Math.sqrt(Math.PI));
  });
  it("never calls a miss zero over a huge range", () => {
    const missed = integrate((x) => Math.exp(-((x - 5e7) ** 2)), 0, 1e8);
    expect(Number.isNaN(missed) || Math.abs(missed - Math.sqrt(Math.PI)) < 1e-6).toBe(true);
  });
  it("still does the ordinary ones", () => {
    near(integrate((x) => x * x, 0, 3), 9);
    near(integrate((x) => 1 / Math.sqrt(x), 0, 1), 2);
    near(integrate((x) => 1 / (x * x), 1, Infinity), 1);
    near(integrate((x) => Math.sin(x), 0, 100), 1 - Math.cos(100));
    expect(integrate(Math.sin, -2, 2)).toBe(0);
    expect(integrate(() => 0, 0, 1)).toBe(0);
    expect(integrate((x) => 1 / x, 0, 1)).toBeNaN();
    expect(integrate((x) => x, -Infinity, Infinity)).toBeNaN();
  });
});

describe("derivative", () => {
  it("is right far from zero and close to it", () => {
    for (const x of [0.3, 100, 1e4, 1e6]) near(derivative(Math.sin, x), Math.cos(x));
    near(derivative(Math.log, 0.001), 1000);
    near(derivative(Math.exp, 0), 1);
    near(derivative((x) => Math.exp(-x / 1e-9), 0), -1e9);
    near(derivative((x) => 1 / x, 1e8), -1e-16);
    expect(derivative(Math.cos, 0)).toBe(0);
    expect(derivative((x) => x ** 3, 0)).toBe(0);
    expect(derivative(() => 5, 2)).toBe(0);
  });
  it("has no answer at a corner, a jump or a pole", () => {
    expect(derivative(Math.abs, 0)).toBeNaN();
    expect(derivative(Math.floor, 2)).toBeNaN();
    expect(derivative((x) => 1 / x, 0)).toBeNaN();
    expect(derivative((x) => Math.log(Math.abs(x)), 0)).toBeNaN();
    near(derivative(Math.abs, -1e-6), -1);
  });
});

it("trig has no huge numbers at its poles, and tiny angles stay tiny", () => {
  expect(FUNCTIONS.tan!(Math.PI / 2)).toBe(Infinity);
  expect(FUNCTIONS.sec!(Math.PI / 2)).toBe(Infinity);
  expect(FUNCTIONS.csc!(Math.PI)).toBe(Infinity);
  expect(FUNCTIONS.sin!(100 * Math.PI)).toBe(0);
  expect(FUNCTIONS.sin!(1e-18)).toBe(1e-18);
  near(FUNCTIONS.tan!(2), Math.tan(2));
  near(FUNCTIONS.tan!(4), Math.tan(4));
});

it("n!!", () => expect([5, 6, 0, -1].map(doubleFactorial)).toEqual([15, 48, 1, 1]));
