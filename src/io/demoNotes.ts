// Made-up notes for the demo barn (demoFiles.ts): a handful written out, then
// many short ones so lists, search and speed can be tried with 100+ horses.
import type { JSONContent } from "@tiptap/core";

export interface DemoNote {
  stall: string;
  name: string;
  content: JSONContent;
}

type Inline = string | { m: string };

const inline = (parts: Inline[]): JSONContent[] =>
  parts.map((p) => (typeof p === "string" ? { type: "text", text: p } : { type: "inlineMath", attrs: { latex: p.m } }));
const p = (...parts: Inline[]): JSONContent => ({ type: "paragraph", content: inline(parts) });
const h = (level: number, text: string): JSONContent => ({ type: "heading", attrs: { level }, content: inline([text]) });
const eq = (latex: string, numbered = false): JSONContent => ({ type: "displayMath", attrs: { latex, numbered } });
const list = (...items: Inline[][]): JSONContent => ({
  type: "bulletList",
  content: items.map((item) => ({ type: "listItem", content: [p(...item)] })),
});
const table = (rows: string[][]): JSONContent => ({
  type: "table",
  content: rows.map((row, r) => ({
    type: "tableRow",
    content: row.map((cell) => ({ type: r === 0 ? "tableHeader" : "tableCell", content: [p(cell)] })),
  })),
});
const note = (stall: string, name: string, ...content: JSONContent[]): DemoNote => ({
  stall,
  name,
  content: { type: "doc", content },
});

const written: DemoNote[] = [
  note(
    "Astronomy",
    "Kepler's laws",
    h(1, "Kepler's laws"),
    p("Planets move on ellipses with the Sun at one focus. The radius is"),
    eq("r=\\frac{a(1-e^2)}{1+e\\cos\\theta}", true),
    h(2, "Second law"),
    p("Equal areas in equal times, so ", { m: "\\frac{dA}{dt}=\\frac{L}{2m}" }, " is constant."),
    h(2, "Third law"),
    eq("T^2=\\frac{4\\pi^2}{GM}a^3", true),
    list(["with ", { m: "a" }, " in AU and ", { m: "T" }, " in years, ", { m: "T^2=a^3" }], ["only for the Sun"]),
  ),
  note(
    "Astronomy",
    "Magnitudes",
    h(1, "Magnitudes"),
    p("Five magnitudes is a factor of 100 in brightness."),
    eq("m_1-m_2=-2.5\\log_{10}\\frac{F_1}{F_2}"),
    eq("m-M=5\\log_{10}\\left(\\frac{d}{10}\\right)"),
    table([
      ["Star", "m", "M"],
      ["Sun", "-26.7", "4.8"],
      ["Sirius", "-1.46", "1.4"],
      ["Vega", "0.03", "0.6"],
    ]),
  ),
  note(
    "Astronomy/Moons",
    "Tides and Roche limit",
    h(1, "Tides"),
    p("The tidal force falls off as the cube of distance."),
    eq("d=2.44R\\left(\\frac{\\rho_M}{\\rho_m}\\right)^{1/3}"),
    p("Inside ", { m: "d" }, " a fluid moon is pulled apart into a ring."),
  ),
  note(
    "Dynamic Planet",
    "Glaciers",
    h(1, "Glaciers"),
    h(2, "Mass balance"),
    p("Accumulation minus ablation. The equilibrium line sits where they cancel."),
    list(["cirque, arete, horn"], ["lateral and terminal moraines"], ["drumlins point down-flow"]),
    h(2, "Flow"),
    eq("\\dot\\varepsilon=A\\tau^3"),
  ),
  note(
    "Calculus",
    "Integration by parts",
    h(1, "Integration by parts"),
    eq("\\int u\\,dv=uv-\\int v\\,du"),
    p("Pick ", { m: "u" }, " by LIATE. Example:"),
    eq("\\int x e^x\\,dx=(x-1)e^x+C"),
    h(2, "Series"),
    eq("e^x=\\sum_{n=0}^{\\infty}\\frac{x^n}{n!}"),
  ),
  note(
    "Physics",
    "Orbital energy",
    h(1, "Orbital energy"),
    p("The total energy depends only on the semi-major axis."),
    eq("E=-\\frac{GMm}{2a}", true),
    p("So the vis-viva equation is ", { m: "v^2=GM\\left(\\frac{2}{r}-\\frac{1}{a}\\right)" }, "."),
  ),
  note(
    "Physics/Waves",
    "Doppler effect",
    h(1, "Doppler effect"),
    eq("f'=f\\frac{v+v_o}{v-v_s}"),
    p("For light and small speeds, ", { m: "\\frac{\\Delta\\lambda}{\\lambda}=\\frac{v}{c}" }, "."),
  ),
  note("", "Reading list", h(2, "To read"), list(["The Sun and stellar structure"], ["Feynman, volume 1"])),
  note("", "Scratch ideas", p("Ask about the lab on Friday. Momentum is ", { m: "p=mv" }, ".")),
];

const TOPICS: [stall: string, topic: string, latex: string][] = [
  ["Astronomy", "Stellar spectra", "\\lambda_{max}T=2.9\\times10^{-3}"],
  ["Astronomy/Moons", "Moon of Jupiter", "a^3=kT^2"],
  ["Dynamic Planet", "River systems", "Q=Av"],
  ["Calculus", "Problem set", "\\lim_{x\\to0}\\frac{\\sin x}{x}=1"],
  ["Physics", "Lab report", "F=ma"],
  ["Physics/Waves", "Standing waves", "f_n=\\frac{nv}{2L}"],
  ["English", "Essay draft", ""],
];

export function demoNotes(): DemoNote[] {
  const many: DemoNote[] = [];
  for (let i = 0; i < 100; i++) {
    const [stall, topic, latex] = TOPICS[i % TOPICS.length];
    const name = `${topic} ${Math.floor(i / TOPICS.length) + 1}`;
    const blocks = [h(1, name), p(`Notes from class ${i + 1}. What we covered and what to review before the test.`)];
    if (latex) blocks.push(eq(latex));
    blocks.push(list(["definitions"], ["worked examples"], ["questions to ask"]));
    many.push(note(stall, name, ...blocks));
  }
  return [...written, ...many];
}
