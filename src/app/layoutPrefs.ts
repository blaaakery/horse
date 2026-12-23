// How the window is laid out: what the right column shows, how wide it is, and
// which panes and bars are visible. Remembered between launches the same way
// the theme is (localStorage, see theme/theme.ts).
import { browserStorage, type ThemeStorage } from "../theme/theme";
import { DECKS, type ColumnView } from "../ui/Sidebar";

const STORAGE_KEY = "horse.layout";

export interface LayoutPrefs {
  /** Is the right column open? (The tab strip stays either way.) */
  open: boolean;
  /** What it shows: the bench (structure over scratch) or one of the decks. */
  view: ColumnView;
  /** The column's width in px. */
  width: number;
  /** The structure pane's height in px, or null to fit what's in it. */
  structureHeight: number | null;
  /** The two halves of the bench. */
  structure: boolean;
  scratch: boolean;
  /** The formatting toolbar. */
  toolbar: boolean;
}

/** Narrow enough for a small laptop, wide enough that the page keeps the attention. */
export const COLUMN_MIN = 250;
export const COLUMN_MAX = 640;
export const STRUCTURE_MIN = 60;
export const STRUCTURE_MAX = 700;

export const DEFAULT_LAYOUT: LayoutPrefs = {
  open: true,
  view: "bench",
  width: 380,
  structureHeight: null,
  structure: true,
  scratch: true,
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
      view: s.view === "bench" ? "bench" : (DECKS.find((d) => d.id === s.view)?.id ?? DEFAULT_LAYOUT.view),
      width: num(s.width, COLUMN_MIN, COLUMN_MAX) ?? DEFAULT_LAYOUT.width,
      structureHeight: num(s.structureHeight, STRUCTURE_MIN, STRUCTURE_MAX),
      structure: bool(s.structure, DEFAULT_LAYOUT.structure),
      scratch: bool(s.scratch, DEFAULT_LAYOUT.scratch),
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

/** Make sure `view` is on screen. An empty bench gets both its panes back. */
export function showView(l: LayoutPrefs, view: ColumnView): LayoutPrefs {
  const empty = view === "bench" && !l.structure && !l.scratch;
  return { ...l, open: true, view, ...(empty ? { structure: true, scratch: true } : {}) };
}

/** View ▸ Structure Pane / Scratch Pane: show it, or hide it if it's already on screen. */
export function toggleBench(l: LayoutPrefs, pane: "structure" | "scratch"): LayoutPrefs {
  const onScreen = l.open && l.view === "bench" && l[pane];
  if (!onScreen) return { ...l, open: true, view: "bench", [pane]: true };
  const next = { ...l, [pane]: false };
  // Hiding the last one closes the column instead of leaving a blank one.
  return next.structure || next.scratch ? next : { ...next, open: false };
}
