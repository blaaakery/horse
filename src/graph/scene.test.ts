import { describe, expect, it } from "vitest";
import { readGraph, nextColor } from "./graphModel";
import { buildScene } from "./scene";
import { graphToSvg } from "./svg";
import { namedPoints, traceAt } from "./trace";
import { toPixels } from "./plot";

const graph = readGraph({});

describe("readGraph", () => {
  it("survives missing and wrong values", () => {
    const g = readGraph({ expressions: [null, { latex: 3 }], variables: "x", view: { xmin: 5, xmax: 1 }, width: 900, height: "a" });
    expect(g.expressions).toEqual([{ id: "e0", latex: "", color: "l1", source: null }]);
    expect(g.view).toMatchObject({ xmin: -10, xmax: 10 });
    expect([g.width, g.height]).toEqual([8, 3.5]);
  });

  it("reads old colors and picks an unused one", () => {
    expect(readGraph({ expressions: [{ color: "l3" }] }).expressions[0]!.color).toBe("l3");
    expect(nextColor([{ color: "l1" }, { color: "l3" }])).toBe("l2");
  });
});

describe("graphToSvg", () => {
  it("stands alone in light colors, with a legend for two curves", () => {
    const svg = graphToSvg({ expressions: [] }, ["y=x", "y=x^2"]);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(svg).not.toContain("var(");
    expect(svg).not.toContain("foreignObject");
    expect(svg).toContain("#004586");
    expect(svg).toContain("graph__legend");
    expect(svg).toContain("y=x²");
  });

  it("shades and marks points", () => {
    const svg = graphToSvg({}, ["y<1", "(1,2)"]);
    expect(svg).toContain("graph__shade");
    expect(svg).toContain("graph__point");
  });
});

describe("trace", () => {
  const scene = buildScene(graph, [{ id: "a", latex: "y=x^2-2", color: "l1" }]);
  const named = namedPoints(scene);
  const px = (x: number, y: number) => toPixels([x, y], scene.view, scene.width, scene.height);

  it("snaps to a zero and names it", () => {
    const [x, y] = px(Math.SQRT2, 0);
    expect(traceAt(scene, [x + 3, y - 3], named)?.label).toBe("zero (1.41, 0)");
  });

  it("otherwise reads the curve under the pointer", () => {
    const t = traceAt(scene, px(2, 2), named)!;
    expect(t.label).toBe("(2, 2)");
    expect(traceAt(scene, px(-8, 0), named)).toBeNull();
  });
});
