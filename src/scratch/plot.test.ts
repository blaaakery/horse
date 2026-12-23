import { describe, expect, it } from "vitest";
import { toPlottable } from "../graph/evaluate";
import { inlineCalls, renameNames, splitCommas } from "./latex";
import { fit, type Plot } from "./plot";
import { Sheet } from "./sheet";

const plot = (line: string, ...before: string[]): Plot => {
  const s = new Sheet();
  before.forEach((l) => s.run(l));
  const r = s.run(line);
  if (r.kind !== "plot") throw new Error(JSON.stringify(r));
  return r.plot;
};

describe("latex helpers", () => {
  it("renames a variable without touching commands or units", () => {
    expect(renameNames("\\frac{r}{\\sqrt r}+\\left.\\mathrm{r}\\right.", { r: "x" })).toBe(
      "\\frac{x}{\\sqrt x}+\\left.\\mathrm{r}\\right.",
    );
    expect(renameNames("\\pi\\theta+v_{0}", { theta: "x", v_0: "2" })).toBe("\\pi x+2");
  });
  it("writes a function call out", () => {
    const fns = new Map([["f", { params: ["t"], latex: "t^2+1" }]]);
    expect(inlineCalls("2f\\left(x\\right)", fns)).toBe("2\\left(\\left(x\\right)^2+1\\right)");
  });
  it("splits at the commas that separate", () => {
    expect(splitCommas("x^2,x\\in\\left\\lbrack0,1\\right\\rbrack").parts).toHaveLength(2);
    expect(splitCommas("\\frac{a}{r,r}").nested).toBe(true);
  });
});

describe("plot lines", () => {
  it("draws the mockup's line and can put it on the page", () => {
    const p = plot(
      "plot-\\frac{GM}{r},r\\in\\left\\lbrack6.4\\times10^6,4\\times10^7\\right\\rbrack",
      "G=6.674e-11",
      "M=5.972e24",
    );
    expect(p.variable).toBe("r");
    expect([p.from, p.to]).toEqual([6.4e6, 4e7]);
    expect(p.ymin).toBeLessThan(-6e7);
    expect(p.ymax).toBeGreaterThan(-1.1e7);
    const g = p.graph!;
    expect(g.variables.map((v) => v.name)).toEqual(["G", "M"]);
    expect(g.view).toMatchObject({ xmin: 6.4e6, xmax: 4e7 });
    const page = toPlottable(g.expressions[0]!.latex);
    expect(page.independent).toBe("x");
    expect(page.fn({ G: 6.674e-11, M: 5.972e24, x: 6.4e6 })).toBeCloseTo(p.points[0]![1], 0);
  });

  it("picks x, or the one unset letter, over -10 to 10", () => {
    expect(plot("plotx^2")).toMatchObject({ variable: "x", from: -10, to: 10 });
    expect(plot("plot\\sin t").variable).toBe("t");
    expect(plot("plot y=x^2,xin[0,2]").to).toBe(2);
    expect(plot("plotx\\theta", "\\theta=2").variable).toBe("x");
  });

  it("plots your functions", () => {
    const p = plot("plotf\\left(x\\right),x\\in[0,3]", "f(x)=x^2");
    expect(p.points[p.points.length - 1]).toEqual([3, 9]);
    expect(toPlottable(p.graph!.expressions[0]!.latex).fn({ x: 3 })).toBe(9);
  });

  it("gives room around asymptotes and flat lines", () => {
    expect(plot("plot\\frac1x").ymax).toBeLessThan(5);
    expect(fit([[0, 2], [1, 2]])).toEqual({ ymin: 1.8, ymax: 2.2 });
  });

  it("says what's wrong", () => {
    const s = new Sheet();
    expect(s.run("plot")).toMatchObject({ message: expect.stringMatching(/what to plot/) });
    expect(s.run("plota+x+b")).toMatchObject({ message: expect.stringMatching(/`a` isn't set/) });
    expect(s.run("plot\\frac{1}{x,x}")).toMatchObject({ message: expect.stringMatching(/Press space/) });
    expect(s.run("plotx,x\\in[1,0]")).toMatchObject({ message: expect.stringMatching(/smaller number/) });
    expect(s.run("plot\\sqrt{-1-x^2}")).toMatchObject({ message: expect.stringMatching(/nothing to draw/) });
  });
});
