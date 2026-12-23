// How the window is laid out: what the right column shows, how wide it is, and
// which panes and bars are visible. Remembered between launches the same way
// the theme is (localStorage, see theme/theme.ts).
import { browserStorage, type ThemeStorage } from "../theme/theme";
import { DECKS, type ColumnView } from "../ui/Sidebar";

const STORAGE_KEY = "horse.layout";

export interface LayoutPrefs {
  /** Is the right column open? (The tab strip stays either way.) */
  open: boolean;
  /** What it shows: the scratch pane, the structure pane or one of the decks. */
  view: ColumnView;
  /** The column's width in px. */
  width: number;
  /** The formatting toolbar. */
  toolbar: boolean;
}

/** Narrow enough for a small laptop, wide enough that the page keeps the attention. */
export const COLUMN_MIN = 250;
export const COLUMN_MAX = 640;

export const DEFAULT_LAYOUT: LayoutPrefs = {
  open: true,
  view: "scratch",
  width: 380,
  toolbar: true,
};

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** The saved layout, with anything missing or invalid replaced by the default. */
export function loadLayout(storage: ThemeStorage | undefined = browserStorage()): LayoutPrefs {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LAYOUT;
    const s = JSON.parse(raw) as Partial<Record<keyof LayoutPrefs, unknown>>;
    const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
    const num = (v: unknown, min: number, max: number) =>
      typeof v === "number" && Number.isFinite(v) ? clamp(Math.round(v), min, max) : null;
    return {
      open: bool(s.open, DEFAULT_LAYOUT.open),
      view: s.view === "structure" ? "structure" : (DECKS.find((d) => d.id === s.view)?.id ?? DEFAULT_LAYOUT.view),
      width: num(s.width, COLUMN_MIN, COLUMN_MAX) ?? DEFAULT_LAYOUT.width,
      toolbar: bool(s.toolbar, DEFAULT_LAYOUT.toolbar),
    };
  } catch {
    // Storage can throw, or hold something that isn't JSON. Use the default.
    return DEFAULT_LAYOUT;
  }
}

export function saveLayout(layout: LayoutPrefs, storage: ThemeStorage | undefined = browserStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Not saving is fine; it still works for this session.
  }
}

/** Click a tab: show it, or close the column if it's the one already showing. */
export function pickTab(l: LayoutPrefs, view: ColumnView): LayoutPrefs {
  if (l.open && l.view === view) return { ...l, open: false };
  return showView(l, view);
}

/** Make sure `view` is on screen. */
export function showView(l: LayoutPrefs, view: ColumnView): LayoutPrefs {
  return { ...l, open: true, view };
}
