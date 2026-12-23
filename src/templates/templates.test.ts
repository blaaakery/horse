import { getSchema, type JSONContent } from "@tiptap/core";
import { validateLatex } from "mathlive";
import { describe, expect, it } from "vitest";
import { noteExtensions } from "../editor/extensions";
import { astronomy } from "./astronomy";
import { BUILT_IN } from "./index";

const schema = getSchema(noteExtensions());

const all = (node: JSONContent): JSONContent[] => [node, ...(node.content ?? []).flatMap(all)];
const formulasIn = (doc: JSONContent): string[] =>
  all(doc).flatMap((n) => (n.type === "inlineMath" || n.type === "displayMath" ? [String(n.attrs?.latex)] : []));

/** Is everything in `part` also in `whole` (which may have more, such as default attributes)? */
function keeps(whole: unknown, part: unknown): boolean {
  if (Array.isArray(part)) return Array.isArray(whole) && whole.length === part.length && part.every((x, i) => keeps(whole[i], x));
  if (typeof part !== "object" || part === null) return whole === part;
  if (typeof whole !== "object" || whole === null) return false;
  return Object.entries(part).every(([k, v]) => keeps((whole as Record<string, unknown>)[k], v));
}

/** validateLatex lets unclosed groups through, so braces and \\left…\\right are counted too. */
function balanced(latex: string): boolean {
  let depth = 0;
  for (const c of latex.replace(/\\[{}]/g, "")) {
    depth += c === "{" ? 1 : c === "}" ? -1 : 0;
    if (depth < 0) return false;
  }
  return depth === 0 && latex.split(/\\left(?![a-z])/).length === latex.split(/\\right(?![a-z])/).length;
}

describe("built-in templates", () => {
  it("each has its own id, a name and a description", () => {
    expect(new Set(BUILT_IN.map((t) => t.id)).size).toBe(BUILT_IN.length);
    for (const t of BUILT_IN) expect(t.name && t.description).toBeTruthy();
  });

  it.each(BUILT_IN.map((t) => [t.id, t] as const))("%s fits the document schema unchanged", (_, t) => {
    const node = schema.nodeFromJSON(t.content);
    node.check();
    expect(keeps(node.toJSON(), t.content)).toBe(true);
  });

  it.each(BUILT_IN.map((t) => [t.id, t] as const))("%s has formulas MathLive can read", (_, t) => {
    const bad = formulasIn(t.content).filter((latex) => !balanced(latex) || validateLatex(latex).length > 0);
    expect(bad).toEqual([]);
  });

  it("the astronomy sheet's quoted numbers follow from its constants", () => {
    const v = (name: string) => astronomy.symbols.find((s) => s.name === name)!.value!;
    const AU = 149597870700;
    const pc = (AU * 648000) / Math.PI;
    const ly = 299792458 * 365.25 * 86400;
    expect(pc / 1e16).toBeCloseTo(3.0857, 4);
    expect(pc / ly).toBeCloseTo(3.2616, 4);
    expect(pc / AU).toBeCloseTo(206265, 0);
    expect((2 * v("G") * v("M_odot")) / v("c") ** 2 / 1000).toBeCloseTo(2.95, 2);
    // Tangential velocity: 1 AU/yr in km/s.
    expect(AU / (365.25 * 86400) / 1000).toBeCloseTo(4.74, 2);
    // Hubble time at 70 km/s/Mpc, in billions of years.
    expect((1e6 * pc) / 70000 / (365.25 * 86400) / 1e9).toBeCloseTo(14, 0);
    // The Sun's luminosity from its radius and temperature.
    expect((4 * Math.PI * v("R_odot") ** 2 * v("sigma") * v("T_odot") ** 4) / v("L_odot")).toBeCloseTo(1, 3);
    // Constants derived from h, c and k.
    const [h, c, k] = [v("h"), v("c"), v("k_B")];
    expect((2 * Math.PI ** 5 * k ** 4) / (15 * h ** 3 * c ** 2) / v("sigma")).toBeCloseTo(1, 8);
    expect((h * c) / (k * 4.965114231744276) / v("b")).toBeCloseTo(1, 8);
  });
});
