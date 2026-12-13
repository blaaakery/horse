// Whether the sidebar is open and which deck it shows, remembered between
// launches the same way the theme is (localStorage, see theme/theme.ts).
import { browserStorage, type ThemeStorage } from "../theme/theme";
import { DECKS, type DeckId } from "../ui/Sidebar";

const STORAGE_KEY = "horse.sidebar";

export interface SidebarPrefs {
  open: boolean;
  deck: DeckId;
}

export const DEFAULT_SIDEBAR: SidebarPrefs = { open: true, deck: "properties" };

/** The saved choice, or the default if nothing valid is saved. */
export function loadSidebarPrefs(storage: ThemeStorage | undefined = browserStorage()): SidebarPrefs {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<SidebarPrefs>;
      const deck = DECKS.find((d) => d.id === saved.deck)?.id ?? DEFAULT_SIDEBAR.deck;
      return { open: typeof saved.open === "boolean" ? saved.open : DEFAULT_SIDEBAR.open, deck };
    }
  } catch {
    // Storage can throw, or hold something that isn't JSON. Use the default.
  }
  return DEFAULT_SIDEBAR;
}

export function saveSidebarPrefs(prefs: SidebarPrefs, storage: ThemeStorage | undefined = browserStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Not saving is fine; it still works for this session.
  }
}
