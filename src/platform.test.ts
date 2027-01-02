import { describe, expect, it } from "vitest";
import { isDeleteKey, isMacPlatform, keyText, mod, onlyMod } from "./platform";

const held = (...keys: ("meta" | "ctrl" | "alt")[]) => ({
  metaKey: keys.includes("meta"),
  ctrlKey: keys.includes("ctrl"),
  altKey: keys.includes("alt"),
});

describe("which computer", () => {
  it("knows Windows from a Mac", () => {
    expect(isMacPlatform("Win32")).toBe(false);
    expect(isMacPlatform("MacIntel")).toBe(true);
  });
});

describe("the command key", () => {
  it("is ⌘ on a Mac and Ctrl on Windows", () => {
    expect(mod(held("meta"), true)).toBe(true);
    expect(mod(held("ctrl"), true)).toBe(false);
    expect(mod(held("ctrl"), false)).toBe(true);
    expect(mod(held("meta"), false)).toBe(false);
  });

  it("isn't AltGr, which Windows reports as Ctrl+Alt", () => {
    expect(onlyMod(held("ctrl"), false)).toBe(true);
    expect(onlyMod(held("ctrl", "alt"), false)).toBe(false);
  });

  it("deletes with ⌘⌫ on a Mac and Delete on Windows", () => {
    expect(isDeleteKey({ key: "Backspace", ...held("meta") }, true)).toBe(true);
    expect(isDeleteKey({ key: "Delete", ...held() }, true)).toBe(false);
    expect(isDeleteKey({ key: "Delete", ...held() }, false)).toBe(true);
    expect(isDeleteKey({ key: "Backspace", ...held() }, false)).toBe(false);
  });
});

describe("naming keys", () => {
  it("leaves Mac text alone", () => {
    expect(keyText("⌘⇧N or Return", true)).toBe("⌘⇧N or Return");
  });

  it("spells them out on Windows, in the usual order", () => {
    expect(keyText("⌘⇧N", false)).toBe("Ctrl+Shift+N");
    expect(keyText("Back to the barn (⇧⌘O)", false)).toBe("Back to the barn (Ctrl+Shift+O)");
    expect(keyText("⌥⌘N", false)).toBe("Ctrl+Alt+N");
    expect(keyText("⌘↵ or ⌥↵", false)).toBe("Ctrl+Enter or Alt+Enter");
    expect(keyText("⇧Space / ⇧Tab", false)).toBe("Shift+Space / Shift+Tab");
    expect(keyText("⌘-click a link", false)).toBe("Ctrl-click a link");
    expect(keyText("⌘Return to save. Return opens", false)).toBe("Ctrl+Enter to save. Enter opens");
    expect(keyText("⌘↑", false)).toBe("Ctrl+↑");
    expect(keyText("⌘⌫", false)).toBe("Delete");
    expect(keyText("⇧", false)).toBe("Shift");
  });
});
