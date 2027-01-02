import { describe, expect, it } from "vitest";
import { ACTIONS, type ActionId, type EditorAction } from "../editor/actions";
import { formatAccelerator, toProseMirrorKey } from "../editor/shortcuts";
import { MATH_MODE_SHORTCUT, menuFor, allEntries, type MenuEntry } from "./menuSpec";
import { menuItemFor } from "./useMenuKeys";

function shortcutOf(e: MenuEntry): string | undefined {
  if (e.type === "action") return (ACTIONS[e.action] as EditorAction).shortcut;
  if (e.type === "command" || e.type === "stub") return e.shortcut;
  return undefined;
}

describe("formatAccelerator", () => {
  it("uses Mac symbols in the standard order", () => {
    expect(formatAccelerator("CmdOrCtrl+B", true)).toBe("⌘B");
    expect(formatAccelerator("CmdOrCtrl+Shift+X", true)).toBe("⇧⌘X");
    expect(formatAccelerator("Ctrl+Alt+Shift+CmdOrCtrl+K", true)).toBe("⌃⌥⇧⌘K");
  });

  it("shows digits and punctuation as typed", () => {
    expect(formatAccelerator("CmdOrCtrl+Shift+Digit8", true)).toBe("⇧⌘8");
    expect(formatAccelerator("CmdOrCtrl+BracketRight", true)).toBe("⌘]");
    expect(formatAccelerator("CmdOrCtrl+Backslash", true)).toBe("⌘\\");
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

describe("shortcuts on Windows", () => {
  const press = (key: string, code: string, held = "", altGr = false) =>
    ({
      key,
      code,
      ctrlKey: held.includes("ctrl"),
      shiftKey: held.includes("shift"),
      altKey: held.includes("alt"),
      metaKey: held.includes("meta"),
      getModifierState: () => altGr,
    }) as unknown as KeyboardEvent;
  const found = (e: KeyboardEvent) => {
    const item = menuItemFor(e, allEntries(menuFor(false)));
    return item?.type === "action" ? item.action : item?.id;
  };

  it("spells them out", () => {
    expect(formatAccelerator("CmdOrCtrl+Shift+X", false)).toBe("Ctrl+Shift+X");
    expect(formatAccelerator("CmdOrCtrl+Alt+Digit1", false)).toBe("Ctrl+Alt+1");
    expect(formatAccelerator("CmdOrCtrl+Shift+Enter", false)).toBe("Ctrl+Shift+Enter");
    expect(formatAccelerator("F5", false)).toBe("F5");
  });

  it("finds the menu item for a key press", () => {
    expect(found(press("s", "KeyS", "ctrl"))).toBe("file.save");
    expect(found(press("S", "KeyS", "ctrl shift"))).toBe("file.saveAs");
    expect(found(press("F11", "F11"))).toBe("view.fullScreen");
    expect(found(press(",", "Comma", "ctrl"))).toBe("app.settings");
    expect(found(press("*", "Digit8", "ctrl shift"))).toBe("bulletList");
    expect(found(press("+", "Equal", "ctrl shift"))).toBe("view.zoomIn");
    expect(found(press("-", "NumpadSubtract", "ctrl"))).toBe("view.zoomOut");
  });

  it("ignores plain typing, the Windows key and AltGr letters", () => {
    expect(found(press("s", "KeyS"))).toBeUndefined();
    expect(found(press("s", "KeyS", "meta"))).toBeUndefined();
    expect(found(press("ś", "KeyS", "ctrl alt", true))).toBeUndefined();
  });
});

describe("menu bar", () => {
  it("has Writer's menus in order, after the app menu", () => {
    expect(menuFor(true).map((m) => m.label)).toEqual([
      "horse",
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

  it("drops the Mac-only menus on Windows, but nothing that was in them", () => {
    const windows = menuFor(false);
    expect(windows.map((m) => m.label)).toEqual(["File", "Edit", "View", "Insert", "Format", "Math", "Table", "Tools", "Help"]);
    const ids = (mac: boolean) => new Set(allEntries(menuFor(mac)).flatMap((e) => (e.type === "command" ? [e.id] : [])));
    // Windows puts a minimize button on every window.
    expect([...ids(true)].filter((id) => !ids(false).has(id))).toEqual(["window.minimize"]);
    // Services, Hide and the like don't exist there.
    const natives = allEntries(windows).flatMap((e) => (e.type === "native" ? [e.item] : []));
    expect(natives).toEqual(["Cut", "Copy", "Paste", "SelectAll", "About"]);
  });

  it.each([true, false])("never gives two items the same shortcut (Mac: %s)", (mac) => {
    const seen = new Map<string, number>();
    for (const e of allEntries(menuFor(mac))) {
      const s = shortcutOf(e);
      if (s) seen.set(s, (seen.get(s) ?? 0) + 1);
    }
    const dupes = [...seen].filter(([, n]) => n > 1).map(([s]) => formatAccelerator(s));
    expect(dupes).toEqual([]);
  });

  it("keeps ⌘M for Math Mode only", () => {
    const users = allEntries().filter((e) => shortcutOf(e) === MATH_MODE_SHORTCUT);
    expect(users).toEqual([{ type: "action", action: "mathMode" }]);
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
