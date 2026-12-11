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
  setTheme: (theme: ThemeName) => void;
}

export interface BuiltMenu {
  /** Moves the checkmark in View ▸ Appearance. */
  showTheme: (theme: ThemeName) => Promise<void>;
}

type Item = MenuItem | CheckMenuItem | PredefinedMenuItem | Submenu;

export async function installAppMenu(handlers: MenuHandlers, theme: ThemeName): Promise<BuiltMenu> {
  const themeItems = new Map<ThemeName, CheckMenuItem>();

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
      case "stub":
        return MenuItem.new({ text: entry.label, accelerator: entry.shortcut, enabled: false });
      case "native":
        return PredefinedMenuItem.new({
          // "About" takes the app's name and version; the rest are plain names.
          item: entry.item === "About" ? { About: { name: "noted", version: APP_VERSION } } : entry.item,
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
  };
}
