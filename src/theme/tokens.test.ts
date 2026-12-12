import { describe, expect, it } from "vitest";
import { cssVarName, themeToCss, tokens } from "./tokens";
import { loadTheme, nextTheme, saveTheme, type ThemeStorage } from "./theme";

function fakeStorage(initial: Record<string, string> = {}): ThemeStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe("cssVarName", () => {
  it("prefixes and kebab-cases token names", () => {
    expect(cssVarName("appbg")).toBe("--noted-appbg");
    expect(cssVarName("fieldBorder")).toBe("--noted-field-border");
    expect(cssVarName("h1Px")).toBe("--noted-h1-px");
  });
});

describe("themeToCss", () => {
  const css = themeToCss(tokens);

  it("has a block for each theme", () => {
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain(':root[data-theme="light"]');
  });

  it("prints on paper in the light colors whatever theme is showing", () => {
    const print = css.slice(css.indexOf("@media print"));
    expect(print).toContain(":root[data-theme]");
    for (const [key, value] of Object.entries(tokens.themes.light)) {
      expect(print).toContain(`${cssVarName(key)}: ${value};`);
    }
    // Nothing after it can undo it.
    expect(css.trimEnd().endsWith("}")).toBe(true);
    expect(css.indexOf("@media print")).toBeGreaterThan(css.lastIndexOf(':root[data-theme="light"]'));
  });

  it("emits every color token for both themes", () => {
    for (const name of ["dark", "light"] as const) {
      for (const [key, value] of Object.entries(tokens.themes[name])) {
        expect(css).toContain(`${cssVarName(key)}: ${value};`);
      }
    }
  });

  it("adds units to sizes", () => {
    expect(css).toContain("--noted-page-width: 816px;");
    expect(css).toContain("--noted-line-height: 1.5;");
    expect(css).toContain("--noted-body-pt: 12pt;");
  });

  it("gives both themes the same set of tokens", () => {
    expect(Object.keys(tokens.themes.light).sort()).toEqual(Object.keys(tokens.themes.dark).sort());
  });
});

describe("theme persistence", () => {
  it("defaults to dark", () => {
    expect(tokens.default).toBe("dark");
    expect(loadTheme(fakeStorage())).toBe("dark");
    expect(loadTheme(undefined)).toBe("dark");
  });

  it("ignores invalid saved values", () => {
    expect(loadTheme(fakeStorage({ "noted.theme": "purple" }))).toBe("dark");
  });

  it("round-trips a saved theme", () => {
    const s = fakeStorage();
    saveTheme(s, "light");
    expect(loadTheme(s)).toBe("light");
  });

  it("survives storage that throws", () => {
    const broken: ThemeStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadTheme(broken)).toBe("dark");
    expect(() => saveTheme(broken, "light")).not.toThrow();
  });

  it("toggles between dark and light", () => {
    expect(nextTheme("dark")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
  });
});
