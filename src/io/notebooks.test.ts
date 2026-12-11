import { describe, expect, it } from "vitest";
import { MAX_NOTEBOOK_NAME, validateNotebookName } from "./notebooks";

const reason = (raw: string) => {
  const r = validateNotebookName(raw);
  return r.ok ? null : r.reason;
};

describe("validateNotebookName", () => {
  it("accepts an ordinary name, with spaces and symbols, and trims it", () => {
    expect(validateNotebookName("  Astronomy 2026  ")).toEqual({ ok: true, name: "Astronomy 2026" });
    expect(validateNotebookName("Dynamic Planet (Sci-Oly)")).toEqual({ ok: true, name: "Dynamic Planet (Sci-Oly)" });
  });

  it("refuses an empty name", () => {
    expect(reason("")).toContain("needs a name");
    expect(reason("   ")).toContain("needs a name");
  });

  it("refuses names that would escape the notebooks folder or confuse Finder", () => {
    expect(reason("a/b")).toContain("can't contain");
    expect(reason("a\\b")).toContain("can't contain");
    expect(reason("a:b")).toContain("can't contain");
    expect(reason("../up")).not.toBeNull();
    expect(reason(".")).toContain("dot");
    expect(reason("..")).toContain("dot");
    expect(reason(".hidden")).toContain("dot");
  });

  it("refuses a very long name", () => {
    expect(reason("x".repeat(MAX_NOTEBOOK_NAME + 1))).toContain("under");
    expect(validateNotebookName("x".repeat(MAX_NOTEBOOK_NAME)).ok).toBe(true);
  });
});
