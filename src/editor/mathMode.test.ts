import { describe, expect, it } from "vitest";
import { ModeStore, type ActiveMathField } from "./mathMode";

const field = (): ActiveMathField => ({
  kind: "inline",
  mf: {} as ActiveMathField["mf"], // never touched by the store
  pos: () => 0,
  leave: () => {}, command: () => {}, insert: () => {}, latex: () => "",
});

describe("ModeStore", () => {
  it("starts in Text Mode", () => {
    const s = new ModeStore();
    expect(s.mode).toBe("text");
    expect(s.active).toBeNull();
  });

  it("is in Math Mode while a field has focus", () => {
    const s = new ModeStore();
    const f = field();
    s.enter(f);
    expect(s.mode).toBe("math");
    expect(s.active).toBe(f);
    s.exit(f);
    expect(s.mode).toBe("text");
    expect(s.active).toBeNull();
  });

  it("stays in Math Mode when focus moves straight to another field", () => {
    const s = new ModeStore();
    const a = field();
    const b = field();
    s.enter(a);
    s.enter(b); // b gets focus...
    s.exit(a); // ...then a's blur arrives late
    expect(s.mode).toBe("math");
    expect(s.active).toBe(b);
  });

  it("notifies subscribers only when the mode changes", () => {
    const s = new ModeStore();
    let calls = 0;
    const stop = s.subscribe(() => calls++);
    const a = field();
    s.enter(a);
    s.enter(field()); // still math: no notification
    expect(calls).toBe(1);
    stop();
    s.exit(a);
    expect(calls).toBe(1);
  });

  it("keeps the math lock separately from the mode, and tells its own listeners (D-030)", () => {
    const s = new ModeStore();
    let modeCalls = 0;
    let lockCalls = 0;
    s.subscribe(() => modeCalls++);
    s.subscribeLock(() => lockCalls++);
    expect(s.locked).toBe(false);
    s.setLocked(true);
    s.setLocked(true); // no change, no call
    expect(s.locked).toBe(true);
    expect(s.getLockSnapshot()).toBe(true);
    expect(s.mode).toBe("text"); // the lock alone doesn't mean a field has the keyboard
    expect(lockCalls).toBe(1);
    expect(modeCalls).toBe(0);
    s.setLocked(false);
    expect(lockCalls).toBe(2);
  });
});
