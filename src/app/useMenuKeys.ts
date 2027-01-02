// The menu's shortcuts on Windows. There the web view has the keyboard and the
// menu bar never hears it, so the page listens for the menu's own table of
// shortcuts instead. On a Mac the real menu does this.
import { useEffect } from "react";
import { ACTIONS, type ActionId, type EditorAction } from "../editor/actions";
import { matchesAccelerator } from "../editor/shortcuts";
import { allEntries, type AppCommandId, type MenuEntry } from "./menuSpec";

/** The menu item this key press stands for, if any. */
export function menuItemFor(
  e: KeyboardEvent,
  entries: MenuEntry[] = allEntries(),
): Extract<MenuEntry, { type: "action" | "command" }> | null {
  for (const entry of entries) {
    if (entry.type !== "action" && entry.type !== "command") continue;
    const shortcut = entry.type === "action" ? (ACTIONS[entry.action] as EditorAction).shortcut : entry.shortcut;
    if (shortcut && matchesAccelerator(shortcut, e)) return entry;
  }
  return null;
}

/** Commands it makes sense to hold the key down for. */
const REPEATS: AppCommandId[] = ["view.zoomIn", "view.zoomOut"];

const canType = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, math-field") !== null);

export function useMenuKeys(on: boolean, runAction: (id: ActionId) => void, runCommand: (id: AppCommandId) => void): void {
  useEffect(() => {
    if (!on) return;
    // Last in line, like a menu: the note, a formula or a dialog may have used the key already.
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const item = menuItemFor(e);
      if (!item) return;
      // In a text box, Ctrl+Z and the like are the box's own.
      if (item.type === "action" && e.target instanceof Element && e.target.matches("input, textarea")) return;
      e.preventDefault();
      if (item.type === "action") runAction(item.action);
      else if (!e.repeat || REPEATS.includes(item.id)) runCommand(item.id);
    };
    // The web view's own menu has Refresh in it. Keep that menu for text only, where it has copy and paste.
    const onMenu = (e: MouseEvent) => {
      if (!canType(e.target)) e.preventDefault();
    };
    // A file dropped on the window would open in place of horse.
    const onDrop = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("contextmenu", onMenu);
    window.addEventListener("dragover", onDrop);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("contextmenu", onMenu);
      window.removeEventListener("dragover", onDrop);
      window.removeEventListener("drop", onDrop);
    };
  }, [on, runAction, runCommand]);
}
