// The built-in templates, in the order the dialog shows them.
import { astronomy } from "./astronomy";
import { calculus } from "./calculus";
import { earthScience } from "./earth";
import { mechanics } from "./mechanics";
import type { Template } from "./types";
import { classNotes, derivation, labReport, problemSet, studyPlan } from "./writing";

export const BUILT_IN: readonly Template[] = [
  classNotes,
  problemSet,
  derivation,
  labReport,
  astronomy,
  earthScience,
  mechanics,
  calculus,
  studyPlan,
];
