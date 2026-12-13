// Builds the real macOS menu bar from MENU (menuSpec.ts) with Tauri's menu API.
// Only runs inside Tauri; in a plain browser there is no native menu.
import {
  CheckMenuItem,
  Menu,
  MenuItem,
  PredefinedMenuItem,
  Submenu,
  type MenuItemOptions,
} from "@tauri-apps/api/menu";
import { ACTIONS, type ActionId } from "../editor/actions";
import type { ThemeName } from "../theme/tokens";
import { MENU, type AppCommandId, type MenuEntry } from "./menuSpec";
import { version as APP_VERSION } from "../../package.json";

export interface MenuHandlers {
  runAction: (id: ActionId) => void;
  runCommand: (id: AppCommandId) => void;
  /** File ▸ Recent Documents ▸ a note. */
  openRecent: (path: string) => void;
  /** File ▸ Recent Documents ▸ Clear Menu. */
  clearRecent: () => void;
  setTheme: (theme: ThemeName) => void;
}

export interface BuiltMenu {
  /** Moves the checkmark in View ▸ Appearance. */
  showTheme: (theme: ThemeName) => Promise<void>;
  /** Rebuilds File ▸ Recent Documents. `items` are menu text and path, newest first. */
  showRecent: (items: { label: string; path: string }[]) => Promise<void>;
}

type Item = MenuItem | CheckMenuItem | PredefinedMenuItem | Submenu;

export async function installAppMenu(handlers: MenuHandlers, theme: ThemeName): Promise<BuiltMenu> {
  const themeItems = new Map<ThemeName, CheckMenuItem>();
  let recentMenu: Submenu | null = null;
  let recentQueue: Promise<void> = Promise.resolve(); // rebuilds run one at a time

  const build = async (entry: MenuEntry): Promise<Item> => {
    switch (entry.type) {
      case "action": {
        const a = ACTIONS[entry.action];
        const opts: MenuItemOptions = {
          text: a.label,
          accelerator: "shortcut" in a ? a.shortcut : undefined,
          action: () => handlers.runAction(entry.action),
        };
        return MenuItem.new(opts);
      }
      case "command":
        return MenuItem.new({
          text: entry.label,
          accelerator: entry.shortcut,
          action: () => handlers.runCommand(entry.id),
        });
      case "theme": {
        const item = await CheckMenuItem.new({
          text: entry.label,
          checked: entry.theme === theme,
          action: () => handlers.setTheme(entry.theme),
        });
        themeItems.set(entry.theme, item);
        return item;
      }
      case "recent": {
        recentMenu = await Submenu.new({
          text: entry.label,
          items: [await MenuItem.new({ text: "No Recent Documents", enabled: false })],
        });
        return recentMenu;
      }
      case "stub":
        return MenuItem.new({ text: entry.label, accelerator: entry.shortcut, enabled: false });
      case "native":
        return PredefinedMenuItem.new({
          // "About" takes the app's name and version; the rest are plain names.
          item: entry.item === "About" ? { About: { name: "horse", version: APP_VERSION } } : entry.item,
          text: entry.label,
        });
      case "separator":
        return PredefinedMenuItem.new({ item: "Separator" });
      case "submenu":
        return Submenu.new({ text: entry.label, items: await Promise.all(entry.items.map(build)) });
    }
  };

  const submenus: Submenu[] = [];
  for (const top of MENU) {
    const sub = await Submenu.new({ text: top.label, items: await Promise.all(top.items.map(build)) });
    if (top.role === "window") await sub.setAsWindowsMenuForNSApp();
    if (top.role === "help") await sub.setAsHelpMenuForNSApp();
    submenus.push(sub);
  }
  const menu = await Menu.new({ items: submenus });
  await menu.setAsAppMenu();

  return {
    showTheme: async (current) => {
      // A checkmark item toggles itself when clicked, so set both explicitly.
      await Promise.all([...themeItems].map(([name, item]) => item.setChecked(name === current)));
    },
    showRecent: (list) => {
      const rebuild = async (): Promise<void> => {
        const menu = recentMenu;
        if (!menu) return;
        // Menus can't be replaced item by item, so empty it and fill it again.
        while ((await menu.items()).length > 0) await menu.removeAt(0);
        if (list.length === 0) {
          await menu.append(await MenuItem.new({ text: "No Recent Documents", enabled: false }));
          return;
        }
        const items: Item[] = await Promise.all(
          list.map(({ label, path }) => MenuItem.new({ text: label, action: () => handlers.openRecent(path) })),
        );
        items.push(await PredefinedMenuItem.new({ item: "Separator" }));
        items.push(await MenuItem.new({ text: "Clear Menu", action: () => handlers.clearRecent() }));
        await menu.append(items);
      };
      recentQueue = recentQueue.then(rebuild, rebuild);
      return recentQueue;
    },
  };
}
