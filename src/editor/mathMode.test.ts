import { describe, expect, it } from "vitest";
import { ModeStore, type ActiveMathField } from "./mathMode";

const field = (): ActiveMathField => ({ leave: () => {}, command: () => {}, insert: () => {}, latex: () => "" });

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
});
