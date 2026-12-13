// Autocomplete rules from docs/MATH_INPUT.md, tested against the real
// spec/commands.json (so editing the JSON can't silently break a rule).
import { describe, expect, it } from "vitest";
import { commandAtEnd, decide, functionAtEnd, greekAtEnd, match, replacementAt } from "./autocomplete";
import { REPLACEMENTS, TRIGGERS, buildTriggers, toMathLiveLatex, type CommandsSpec } from "./commands";
import spec from "../../spec/commands.json";

const names = (run: string) => match(run, TRIGGERS).map((t) => t.trigger);

describe("commands.json", () => {
  it("turns #n slots into MathLive placeholders", () => {
    expect(toMathLiveLatex("\\frac{#0}{#1}")).toBe("\\frac{\\placeholder{}}{\\placeholder{}}");
  });

  it("uses each slot exactly once, and slotOrder lists every slot", () => {
    for (const c of (spec as CommandsSpec).commands) {
      const inLatex = [...c.latex.matchAll(/#(\d+)/g)].map((m) => Number(m[1]));
      const all = c.slots.map((_, i) => i);
      expect([...inLatex].sort(), c.trigger).toEqual(all);
      expect([...c.slotOrder].sort(), c.trigger).toEqual(all);
    }
  });

  it("maps slotOrder to left-to-right placeholder positions", () => {
    // log is \log_{#0}#1 with slotOrder [1, 0]: the argument (2nd box on
    // screen) comes first, the optional base second.
    const log = TRIGGERS.find((t) => t.trigger === "log" && t.kind === "command");
    expect(log?.tabOrder).toEqual([1, 0]);
    const int = TRIGGERS.find((t) => t.trigger === "int");
    expect(int?.tabOrder).toEqual([0, 1, 2, 3]);
  });

  it("has no trigger twice within a kind", () => {
    for (const kind of ["command", "greek", "function"] as const) {
      const words = TRIGGERS.filter((t) => t.kind === kind).map((t) => t.trigger);
      expect(new Set(words).size, kind).toBe(words.length);
    }
  });

  it("makes Greek letters auto and function names unlisted", () => {
    const t = buildTriggers();
    expect(t.find((x) => x.trigger === "alpha")).toMatchObject({ auto: true, listed: true, latex: "\\alpha" });
    expect(t.find((x) => x.trigger === "Gamma")).toMatchObject({ latex: "\\Gamma", name: "Capital Gamma" });
    expect(t.find((x) => x.trigger === "sin")).toMatchObject({ listed: false, latex: "\\sin" });
  });
});

describe("rule 2: matching and ranking", () => {
  it("matches by prefix", () => {
    expect(names("in")).toEqual(["int", "inf"]); // priority 10 before 8
  });

  it("ranks exact matches first, then priority, then alphabetically", () => {
    expect(names("int")[0]).toBe("int");
    expect(names("i")).toEqual(["int", "inf", "iint", "iff", "implies", "iota"]); // 10, 8, 5, then Greek
    expect(names("de")).toEqual(["deriv", "deg", "delta"]);
  });

  it("is case-sensitive, so capitals give capital Greek letters", () => {
    expect(names("Ga")).toEqual(["Gamma"]);
    expect(names("ga")).toEqual(["gamma"]);
  });

  it("never lists function names", () => {
    expect(names("si")).toEqual(["sim", "sigma"]);
  });

  it("needs at least 2 letters before showing the list", () => {
    expect(decide("i", TRIGGERS)).toEqual({ kind: "none" });
    expect(decide("in", TRIGGERS)).toMatchObject({ kind: "list" });
  });
});

describe("test case 2/3: int", () => {
  it("waits with a list while more than one command fits (in -> int, inf)", () => {
    expect(decide("in", TRIGGERS)).toMatchObject({ kind: "list" });
  });

  it("inserts ∫ as soon as int is typed, since nothing longer starts with it (D-009)", () => {
    expect(decide("int", TRIGGERS)).toMatchObject({ kind: "insert", length: 3, trigger: { trigger: "int", slots: 4 } });
  });

  it("keeps the letters once dismissed with Esc or ⌘Z (D-006)", () => {
    expect(decide("int", TRIGGERS, { dismissed: true })).toEqual({ kind: "none" });
  });
});

describe("rule 5 / test case 4: auto-insert", () => {
  it("inserts alpha at once, with no list", () => {
    expect(decide("alpha", TRIGGERS)).toMatchObject({ kind: "insert", length: 5, trigger: { latex: "\\alpha" } });
  });

  it("shows the list on the way to an auto word", () => {
    expect(decide("alp", TRIGGERS)).toMatchObject({ kind: "list" });
  });

  it("inserts sqrt at once, with a slot", () => {
    expect(decide("sqrt", TRIGGERS)).toMatchObject({ kind: "insert", trigger: { slots: 1 } });
  });

  it("inserts inf (∞) at once even though int shares its prefix", () => {
    expect(decide("inf", TRIGGERS)).toMatchObject({ kind: "insert", trigger: { latex: "\\infty" } });
  });

  it("inserts any command once its word is complete and unique (frac, sum, log)", () => {
    expect(decide("frac", TRIGGERS)).toMatchObject({ kind: "insert", trigger: { slots: 2 } });
    expect(decide("sum", TRIGGERS)).toMatchObject({ kind: "insert", trigger: { trigger: "sum" } });
    // The log command (with a base slot) wins over the plain function name.
    expect(decide("log", TRIGGERS)).toMatchObject({ kind: "insert", trigger: { kind: "command" } });
  });

  it("waits while a longer trigger still starts with the word", () => {
    // Every trigger that is a prefix of another must keep waiting.
    for (const t of TRIGGERS.filter((x) => x.listed)) {
      const longer = TRIGGERS.some((x) => x.trigger !== t.trigger && x.trigger.startsWith(t.trigger));
      expect(decide(t.trigger, TRIGGERS).kind, t.trigger).toBe(longer ? "list" : "insert");
    }
  });

  it("does not auto-insert after Esc", () => {
    expect(decide("alpha", TRIGGERS, { dismissed: true })).toEqual({ kind: "none" });
  });
});

describe("test case 7: function names become upright", () => {
  it("makes sin upright right away", () => {
    expect(decide("sin", TRIGGERS)).toMatchObject({ kind: "insert", length: 3, trigger: { latex: "\\sin" } });
  });

  it("makes ln upright", () => {
    expect(decide("ln", TRIGGERS)).toMatchObject({ kind: "insert", trigger: { latex: "\\ln" } });
  });

  it("merges \\sin + h into \\sinh", () => {
    expect(decide("h", TRIGGERS, { functionBefore: "sin" })).toMatchObject({
      kind: "insert",
      length: 1,
      mergeBefore: true,
      trigger: { latex: "\\sinh" },
    });
  });

  it("leaves a letter after a function alone when they don't merge", () => {
    expect(decide("x", TRIGGERS, { functionBefore: "sin" })).toEqual({ kind: "none" });
  });

  it("finds a function at the end of a longer run, longest first", () => {
    expect(functionAtEnd("xsin", TRIGGERS)?.trigger).toBe("sin");
    expect(functionAtEnd("arcsin", TRIGGERS)?.trigger).toBe("arcsin");
    expect(decide("xsin", TRIGGERS)).toMatchObject({ kind: "insert", length: 3 });
  });

  it("leaves plain variables alone", () => {
    expect(decide("GMm", TRIGGERS)).toEqual({ kind: "none" });
    expect(decide("x", TRIGGERS)).toEqual({ kind: "none" });
  });
});

describe("replacements", () => {
  it("turns * into a multiplication dot", () => {
    expect(replacementAt(["a", "*"], REPLACEMENTS)).toEqual({ length: 1, latex: "\\cdot" });
  });

  it("handles two-character keys", () => {
    expect(replacementAt(["x", "-", ">"], REPLACEMENTS)).toEqual({ length: 2, latex: "\\to" });
    expect(replacementAt(["<", "="], REPLACEMENTS)).toEqual({ length: 2, latex: "\\le" });
    expect(replacementAt([">", "="], REPLACEMENTS)).toEqual({ length: 2, latex: "\\ge" });
    expect(replacementAt(["!", "="], REPLACEMENTS)).toEqual({ length: 2, latex: "\\ne" });
  });

  it("reads MathLive's backslashed symbols as plain characters (\\~ is ~)", () => {
    expect(replacementAt(["\\~", "="], REPLACEMENTS)).toEqual({ length: 2, latex: "\\approx" });
  });

  it("leaves everything else alone", () => {
    expect(replacementAt(["a", "="], REPLACEMENTS)).toBeNull();
    expect(replacementAt(["-"], REPLACEMENTS)).toBeNull();
    // No back arrow: x<-1 must stay "x less than minus 1".
    expect(replacementAt(["x", "<", "-"], REPLACEMENTS)).toBeNull();
    expect(replacementAt([], REPLACEMENTS)).toBeNull();
    expect(replacementAt(["\\cdot"], REPLACEMENTS)).toBeNull();
  });

  it("ignores the JSON's $comment", () => {
    expect(Object.keys(REPLACEMENTS)).not.toContain("$comment");
  });
});

describe("Greek names at the end of a word (rtheta -> rθ)", () => {
  it("turns the end of a run into its Greek letter", () => {
    expect(decide("rtheta", TRIGGERS)).toMatchObject({ kind: "insert", length: 5, trigger: { latex: "\\theta" } });
    expect(decide("dphi", TRIGGERS)).toMatchObject({ kind: "insert", length: 3, trigger: { latex: "\\phi" } });
    expect(decide("Gamma", TRIGGERS)).toMatchObject({ kind: "insert", length: 5 }); // whole word, as before
  });

  it("prefers the longest name (theta, not eta)", () => {
    expect(greekAtEnd("xtheta", TRIGGERS)?.trigger).toBe("theta");
    expect(greekAtEnd("xzeta", TRIGGERS)?.trigger).toBe("zeta");
  });

  it("waits while the end could still become a longer name", () => {
    expect(decide("xepsi", TRIGGERS)).toEqual({ kind: "none" }); // epsilon?
    expect(decide("xepsilon", TRIGGERS)).toMatchObject({ kind: "insert", trigger: { trigger: "epsilon" } });
    expect(decide("xupsi", TRIGGERS)).toEqual({ kind: "none" }); // upsilon?
  });

  it("doesn't fire while the whole run is still on its way to a word", () => {
    // "epsi" itself is shown as a list (epsilon), never turned into e·ψ.
    expect(decide("epsi", TRIGGERS)).toMatchObject({ kind: "list" });
    expect(decide("thet", TRIGGERS)).toMatchObject({ kind: "list" });
  });

  it("leaves plain variables alone", () => {
    expect(decide("GMm", TRIGGERS)).toEqual({ kind: "none" });
    expect(decide("dr", TRIGGERS)).toEqual({ kind: "none" });
  });
});

describe("letters that arrive together (typed fast)", () => {
  it("finishes a Greek name the run has moved past", () => {
    expect(decide("pir", TRIGGERS)).toMatchObject({ kind: "insert", length: 2, after: "r", trigger: { latex: "\\pi" } });
    expect(decide("xthetax", TRIGGERS)).toMatchObject({ kind: "insert", length: 5, after: "x" });
  });

  it("doesn't fire while the run still spells something", () => {
    expect(decide("pr", TRIGGERS)).toMatchObject({ kind: "list" }); // prod
    expect(decide("GMm", TRIGGERS)).toEqual({ kind: "none" });
  });
});

describe("a command word right after letters (2xint -> 2x then the integral)", () => {
  it("inserts a unique command word at the end of the run", () => {
    expect(decide("xint", TRIGGERS)).toMatchObject({ kind: "insert", length: 3, trigger: { trigger: "int" } });
    expect(decide("xsum", TRIGGERS)).toMatchObject({ kind: "insert", length: 3, trigger: { trigger: "sum" } });
    expect(decide("yfrac", TRIGGERS)).toMatchObject({ kind: "insert", length: 4, trigger: { trigger: "frac" } });
  });

  it("waits while the end could still become a longer word", () => {
    expect(decide("zin", TRIGGERS)).toEqual({ kind: "none" }); // int? inf?
    expect(decide("xinf", TRIGGERS)).toMatchObject({ kind: "insert", trigger: { trigger: "inf" } });
    expect(decide("xsq", TRIGGERS)).toEqual({ kind: "none" }); // sqrt?
    expect(decide("xnth", TRIGGERS)).toEqual({ kind: "none" }); // nthroot?
  });

  it("leaves words that are only a prefix of a longer one", () => {
    // "int" is complete, but "iint" and "oint" exist: "xiint" must be the double integral, not x·i·∫.
    expect(commandAtEnd("xiint", TRIGGERS)?.trigger).toBe("iint");
  });

  it("keeps two-letter command words list-only", () => {
    expect(commandAtEnd("xpm", TRIGGERS)).toBeNull();
  });

  it("leaves plain variables alone", () => {
    expect(decide("xyz", TRIGGERS)).toEqual({ kind: "none" });
    expect(decide("xy", TRIGGERS)).toEqual({ kind: "none" });
  });
});

describe("unit and text: upright text inside a formula (D-015)", () => {
  it("both words insert the same invisible-bracket group with one slot", () => {
    for (const word of ["unit", "text"]) {
      const d = decide(word, TRIGGERS);
      expect(d).toMatchObject({ kind: "insert", length: word.length, trigger: { slots: 1, latex: "\\left.\\placeholder{}\\right." } });
    }
  });

  it("show in the list while the word is still being typed", () => {
    expect(decide("te", TRIGGERS)).toMatchObject({ kind: "list" });
    expect(decide("un", TRIGGERS)).toMatchObject({ kind: "list" });
  });
});
