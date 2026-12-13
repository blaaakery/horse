import { describe, expect, it } from "vitest";
import { MAX_STALL_NAME, validateStallName } from "./stalls";

const reason = (raw: string) => {
  const r = validateStallName(raw);
  return r.ok ? null : r.reason;
};

describe("validateStallName", () => {
  it("accepts an ordinary name, with spaces and symbols, and trims it", () => {
    expect(validateStallName("  Astronomy 2026  ")).toEqual({ ok: true, name: "Astronomy 2026" });
    expect(validateStallName("Dynamic Planet (Sci-Oly)")).toEqual({ ok: true, name: "Dynamic Planet (Sci-Oly)" });
  });

  it("refuses an empty name", () => {
    expect(reason("")).toContain("needs a name");
    expect(reason("   ")).toContain("needs a name");
  });

  it("refuses names that would escape the stalls folder or confuse Finder", () => {
    expect(reason("a/b")).toContain("can't contain");
    expect(reason("a\\b")).toContain("can't contain");
    expect(reason("a:b")).toContain("can't contain");
    expect(reason("../up")).not.toBeNull();
    expect(reason(".")).toContain("dot");
    expect(reason("..")).toContain("dot");
    expect(reason(".hidden")).toContain("dot");
  });

  it("refuses a very long name", () => {
    expect(reason("x".repeat(MAX_STALL_NAME + 1))).toContain("under");
    expect(validateStallName("x".repeat(MAX_STALL_NAME)).ok).toBe(true);
  });
});
