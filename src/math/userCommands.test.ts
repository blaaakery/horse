import { describe, expect, it } from "vitest";
import { decide } from "./autocomplete";
import { TRIGGERS } from "./commands";
import { buildDictionary, OWN_SECTION } from "./dictionary";
import { hasShape } from "./equationSearch";
import { checkCode, parseUserCommands, toTrigger, UserCommandStore, type UserCommand } from "./userCommands";

const kepler: UserCommand = { code: "kepler", name: "Kepler's third law", latex: "T^2=\\frac{4\\pi^2}{G\\placeholder{}}a^3" };

function fakeStorage(initial: string | null = null) {
  let value = initial;
  return { getItem: () => value, setItem: (_: string, v: string) => void (value = v), read: () => value };
}

describe("your own commands", () => {
  it("behaves like a built-in command, with a slot for each empty box", () => {
    const t = toTrigger(kepler);
    expect(t).toMatchObject({ trigger: "kepler", slots: 1, tabOrder: [0], listed: true, own: true });
    const store = new UserCommandStore(fakeStorage());
    store.put(kepler);
    expect(decide("kepler", store.getTriggers())).toMatchObject({ kind: "insert", trigger: { trigger: "kepler" } });
    expect(decide("kep", store.getTriggers())).toMatchObject({ kind: "list" });
  });

  it("is saved, edited in place, removed and put back", () => {
    const storage = fakeStorage();
    const store = new UserCommandStore(storage);
    store.put(kepler);
    store.put({ code: "vis", name: "vis", latex: "v" });
    store.put({ ...kepler, code: "kep" }, "kepler");
    expect(store.getSnapshot().map((c) => c.code)).toEqual(["kep", "vis"]);
    const at = store.remove("kep");
    expect(new UserCommandStore(storage).getSnapshot().map((c) => c.code)).toEqual(["vis"]);
    store.insertAt(at, { ...kepler, code: "kep" });
    expect(new UserCommandStore(storage).getSnapshot().map((c) => c.code)).toEqual(["kep", "vis"]);
  });

  it("skips damaged entries instead of losing the rest", () => {
    expect(parseUserCommands("not json")).toEqual([]);
    expect(parseUserCommands('{"a":1}')).toEqual([]);
    const text = JSON.stringify([null, 3, { code: "a1", latex: "x" }, { code: "ok", latex: "" }, { code: "good", latex: "x" }, kepler, kepler]);
    expect(parseUserCommands(text)).toEqual([{ code: "good", name: "good", latex: "x" }, kepler]);
  });

  it("works when storage is blocked", () => {
    const broken = {
      getItem: (): string => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    const store = new UserCommandStore(broken);
    store.put(kepler);
    expect(store.getSnapshot()).toEqual([kepler]);
  });

  it("refuses codes that can't work", () => {
    expect(checkCode("k2", TRIGGERS).problem).toMatch(/Letters only/);
    expect(checkCode("k", TRIGGERS).problem).toMatch(/2 letters/);
    expect(checkCode("int", TRIGGERS).problem).toMatch(/built in/);
    expect(checkCode("kepler", [...TRIGGERS, toTrigger(kepler)]).problem).toMatch(/already have/);
  });

  it("warns when a built-in will start waiting, or yours will", () => {
    expect(checkCode("integral", TRIGGERS)).toEqual({ problem: null, warning: expect.stringMatching(/“int” will now wait/) });
    expect(checkCode("in", TRIGGERS).problem ?? checkCode("in", TRIGGERS).warning).toBeTruthy();
    expect(checkCode("alph", TRIGGERS).warning).toMatch(/“alph” will wait/);
    expect(checkCode("qz", TRIGGERS).warning).toMatch(/Short word/);
    expect(checkCode("kepler", TRIGGERS)).toEqual({ problem: null, warning: null });
  });

  it("shows up in the dictionary's own section, first", () => {
    const own = buildDictionary([toTrigger(kepler), ...TRIGGERS])[0]!;
    expect(own.id).toBe(OWN_SECTION);
    expect(own.entries.map((e) => e.code)).toEqual(["kepler"]);
  });

  it("is findable in equation search by its shape", () => {
    expect(hasShape("T^2=\\frac{4\\pi^2}{GM}a^3", kepler)).toBe(true);
    expect(hasShape("E=mc^2", kepler)).toBe(false);
  });
});
