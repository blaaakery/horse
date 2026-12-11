// Autocomplete rules from docs/MATH_INPUT.md, tested against the real
// spec/commands.json (so editing the JSON can't silently break a rule).
import { describe, expect, it } from "vitest";
import { decide, functionAtEnd, match } from "./autocomplete";
import { TRIGGERS, buildTriggers, toMathLiveLatex, type CommandsSpec } from "./commands";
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
    expect(names("i")).toEqual(["int", "inf", "iint", "iota"]); // 10, 8, 5, then Greek
    expect(names("de")).toEqual(["deriv", "deg", "delta"]);
  });

  it("is case-sensitive, so capitals give capital Greek letters", () => {
    expect(names("Ga")).toEqual(["Gamma"]);
    expect(names("ga")).toEqual(["gamma"]);
  });

  it("never lists function names", () => {
    expect(names("si")).toEqual(["sigma"]);
  });

  it("needs at least 2 letters before showing the list", () => {
    expect(decide("i", TRIGGERS)).toEqual({ kind: "none" });
    expect(decide("in", TRIGGERS)).toMatchObject({ kind: "list" });
  });
});

describe("test case 2/3: int shows a list and waits", () => {
  it("shows ∫, ∬… for int and does not auto-insert", () => {
    const d = decide("int", TRIGGERS);
    expect(d.kind).toBe("list");
    if (d.kind === "list") expect(d.items[0].trigger).toBe("int");
  });

  it("keeps the letters once dismissed with Esc (D-006)", () => {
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

  it("does not auto-insert when a non-auto command has the same word (log)", () => {
    expect(decide("log", TRIGGERS)).toMatchObject({ kind: "list" });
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
