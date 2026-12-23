// The built-in templates you write into: class notes, a problem set, a
// derivation, a lab report and a study plan.
import { bullets, checklist, doc, eq, h1, h2, labelled, numbered, p, pageBreak, steps, table } from "./blocks";
import type { Template } from "./types";

const R = String.raw;

const cue = (text: string) => [text, ""];

export const classNotes: Template = {
  id: "class-notes",
  name: "Class notes",
  description: "Cue column, notes column, summary at the end.",
  symbols: [],
  content: doc(
    h1("Class notes"),
    p("Class:     Date:     Topic:"),
    table(
      ["Cues and questions", "Notes"],
      [cue("What is the main idea?"), cue("Key formula"), cue("Example"), cue("What confused me?"), cue(""), cue("")],
      [180, 444],
    ),
    h2("Summary"),
    p("In two or three sentences, without looking above:"),
    p(),
  ),
};

const problem = (n: number) => [
  h2(`Problem ${n}`),
  p(),
  labelled("Given"),
  labelled("Find"),
  labelled("Solve"),
  p(),
  labelled("Check"),
  checklist("Units work out", "The size and sign make sense"),
];

export const problemSet: Template = {
  id: "problem-set",
  name: "Problem set",
  description: "Given, find, solve and check for each problem.",
  symbols: [],
  content: doc(h1("Problem set"), p("Class:     Due:"), ...problem(1), ...problem(2), ...problem(3), p()),
};

export const derivation: Template = {
  id: "derivation",
  name: "Derivation",
  description: "Start, one formula per step, result. Has a short example.",
  symbols: [],
  content: doc(
    h1("Derivation"),
    labelled("Goal", "Kepler's third law for a circular orbit (an example: replace it)."),
    h2("Start"),
    p(R`Gravity is the centripetal force on a small mass $m$ orbiting a large mass $M$.`),
    numbered(R`\frac{GMm}{r^2}=\frac{mv^2}{r}`),
    h2("Steps"),
    p("Cancel and solve for the speed."),
    numbered(R`v^2=\frac{GM}{r}`),
    p("One orbit is a circle covered in one period."),
    numbered(R`v=\frac{2\pi r}{T}`),
    h2("Result"),
    numbered(R`T^2=\frac{4\pi^2}{GM}r^3`),
    labelled("Check", "a bigger orbit takes longer."),
    p(),
  ),
};

export const labReport: Template = {
  id: "lab-report",
  name: "Lab report",
  description: "Question to conclusion, with a data table and error.",
  symbols: [],
  content: doc(
    h1("Lab report"),
    p("Name:     Partners:     Date:"),
    h2("Question"),
    p(),
    h2("Hypothesis"),
    p("If …, then …, because …"),
    h2("Variables"),
    labelled("Changed"),
    labelled("Measured"),
    labelled("Kept the same"),
    h2("Materials"),
    bullets(""),
    h2("Procedure"),
    steps(""),
    // The data table starts a page, so it can be printed and filled in at the bench.
    pageBreak(),
    h2("Data"),
    table(["Trial", "Changed ( )", "Measured ( )", "Notes"], [["1", "", "", ""], ["2", "", "", ""], ["3", "", "", ""]]),
    h2("Calculations"),
    eq(R`\bar{x}=\frac{x_1+x_2+x_3}{3}`),
    eq(R`\text{percent error}=\frac{\left|\text{measured}-\text{accepted}\right|}{\left|\text{accepted}\right|}\times100\%`),
    h2("Analysis"),
    p("What the data shows:"),
    p("Where error came from:"),
    h2("Conclusion"),
    p("Was the hypothesis supported? Which numbers say so?"),
    p(),
  ),
};

const day = (title: string, ...items: string[]) => [h2(title), checklist(...items)];

export const studyPlan: Template = {
  id: "study-plan",
  name: "Study plan",
  description: "Small steps, one short list a day.",
  symbols: [],
  content: doc(
    h1("Study plan"),
    labelled("Test"),
    labelled("On"),
    p("Do one box at a time. Each is about 15 minutes."),
    ...day("Day 1: see what's there", "List the topics", "Star the two hardest", "Do 3 problems cold"),
    ...day("Day 2: hardest topic", "Reread my notes on it", "Write its formulas from memory", "Do 3 problems"),
    ...day("Day 3: second hardest", "Reread my notes on it", "Write its formulas from memory", "Do 3 problems"),
    ...day("Day 4: mix", "One problem from each topic", "Redo the ones I missed"),
    ...day("Day before", "Practice test, timed", "Fix the misses", "Pack calculator and notes sheet", "Go to bed on time"),
    p(),
  ),
};
