import { describe, expect, it } from "vitest";
import { ACTIONS, type ActionId, type EditorAction } from "../editor/actions";
import { formatAccelerator, toProseMirrorKey } from "../editor/shortcuts";
import { MATH_MODE_SHORTCUT, MENU, allEntries, type MenuEntry } from "./menuSpec";

function shortcutOf(e: MenuEntry): string | undefined {
  if (e.type === "action") return (ACTIONS[e.action] as EditorAction).shortcut;
  if (e.type === "command" || e.type === "stub") return e.shortcut;
  return undefined;
}

describe("formatAccelerator", () => {
  it("uses Mac symbols in the standard order", () => {
    expect(formatAccelerator("CmdOrCtrl+B")).toBe("⌘B");
    expect(formatAccelerator("CmdOrCtrl+Shift+X")).toBe("⇧⌘X");
    expect(formatAccelerator("Ctrl+Alt+Shift+CmdOrCtrl+K")).toBe("⌃⌥⇧⌘K");
  });

  it("shows digits and punctuation as typed", () => {
    expect(formatAccelerator("CmdOrCtrl+Shift+Digit8")).toBe("⇧⌘8");
    expect(formatAccelerator("CmdOrCtrl+BracketRight")).toBe("⌘]");
    expect(formatAccelerator("CmdOrCtrl+Backslash")).toBe("⌘\\");
  });
});

describe("toProseMirrorKey", () => {
  it("converts to ProseMirror keymap names", () => {
    expect(toProseMirrorKey("CmdOrCtrl+B")).toBe("Mod-b");
    expect(toProseMirrorKey("CmdOrCtrl+Shift+X")).toBe("Mod-Shift-x");
    expect(toProseMirrorKey("CmdOrCtrl+Shift+Digit7")).toBe("Mod-Shift-7");
    expect(toProseMirrorKey("CmdOrCtrl+BracketLeft")).toBe("Mod-[");
  });
});

describe("menu bar", () => {
  it("has Writer's menus in order, after the app menu", () => {
    expect(MENU.map((m) => m.label)).toEqual([
      "noted",
      "File",
      "Edit",
      "View",
      "Insert",
      "Format",
      "Math",
      "Table",
      "Tools",
      "Window",
      "Help",
    ]);
  });

  it("never gives two items the same shortcut", () => {
    const seen = new Map<string, number>();
    for (const e of allEntries()) {
      const s = shortcutOf(e);
      if (s) seen.set(s, (seen.get(s) ?? 0) + 1);
    }
    const dupes = [...seen].filter(([, n]) => n > 1).map(([s]) => formatAccelerator(s));
    expect(dupes).toEqual([]);
  });

  it("keeps ⌘M for Math Mode only", () => {
    const users = allEntries().filter((e) => shortcutOf(e) === MATH_MODE_SHORTCUT);
    expect(users).toEqual([{ type: "stub", label: "Math Mode", milestone: 2, shortcut: MATH_MODE_SHORTCUT }]);
  });

  it("doesn't steal standard Mac shortcuts for formatting", () => {
    const actionKeys = (Object.values(ACTIONS) as EditorAction[]).map((a) => a.shortcut);
    for (const reserved of ["CmdOrCtrl+Shift+S", "CmdOrCtrl+Comma", "CmdOrCtrl+Period", "CmdOrCtrl+H", "CmdOrCtrl+Q", "CmdOrCtrl+W"]) {
      expect(actionKeys).not.toContain(reserved);
    }
  });

  it("puts every editor action with a shortcut somewhere in the menu", () => {
    const inMenu = new Set(allEntries().flatMap((e) => (e.type === "action" ? [e.action] : [])));
    const withShortcut = (Object.keys(ACTIONS) as ActionId[]).filter((id) => (ACTIONS[id] as EditorAction).shortcut);
    expect(withShortcut.filter((id) => !inMenu.has(id))).toEqual([]);
  });

  it("offers both themes under View ▸ Appearance", () => {
    const themes = allEntries().flatMap((e) => (e.type === "theme" ? [e.theme] : []));
    expect(themes.sort()).toEqual(["dark", "light"]);
  });
});
