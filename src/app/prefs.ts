// horse's settings (Settings… / Tools ▸ Options…, Page Style…, View toggles),
// remembered between launches the same way the theme and sidebar are.
import { browserStorage, type ThemeStorage } from "../theme/theme";

const STORAGE_KEY = "horse.prefs";

export type PaperSize = "letter" | "a4";

export interface Prefs {
  /** Open the barn when horse starts (otherwise you start on a blank page). */
  openBarnOnLaunch: boolean;
  /** Underline misspelled words (Tools ▸ Spelling). */
  spellcheck: boolean;
  /** Show ¶ at the end of each paragraph (View ▸ Formatting Marks). */
  formattingMarks: boolean;
  /** Page zoom in percent (View ▸ Zoom In / Zoom Out). */
  zoom: number;
  /** Paper and margins (Format ▸ Page Style…), used on screen, for Print and for PDF. */
  paper: PaperSize;
  marginInches: number;
  /** Properties deck ▸ Math: see src/math/mathSettings.ts. */
  mathAutocomplete: boolean;
  mathItalicVariables: boolean;
  mathUprightFunctions: boolean;
  /** Focus mode fades the paragraphs before the one you're writing. */
  focusDim: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  openBarnOnLaunch: true,
  spellcheck: true,
  formattingMarks: false,
  zoom: 100,
  paper: "letter",
  marginInches: 1,
  mathAutocomplete: true,
  mathItalicVariables: true,
  mathUprightFunctions: true,
  focusDim: true,
};

/** The zoom steps, like Writer's. */
export const ZOOM_STEPS = [50, 75, 90, 100, 110, 125, 150, 175, 200] as const;
export const MARGIN_CHOICES = [0.5, 0.75, 1, 1.25, 1.5] as const;

/** Paper sizes in CSS pixels (96 per inch) and points (72 per inch). */
export const PAPER: Record<PaperSize, { label: string; widthIn: number; heightIn: number }> = {
  letter: { label: "US Letter (8.5 × 11 in)", widthIn: 8.5, heightIn: 11 },
  a4: { label: "A4 (210 × 297 mm)", widthIn: 8.27, heightIn: 11.69 },
};

/** What the print job needs (src-tauri/src/pdf.rs PageSetup), in points. */
export function pageSetup(p: Prefs): { width: number; height: number; margin: number } {
  const paper = PAPER[p.paper];
  return { width: Math.round(paper.widthIn * 72), height: Math.round(paper.heightIn * 72), margin: p.marginInches * 72 };
}

/** The next zoom step up (+1) or down (-1) from `zoom`, staying in range. */
export function stepZoom(zoom: number, by: 1 | -1): number {
  if (by > 0) return ZOOM_STEPS.find((z) => z > zoom) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
  return [...ZOOM_STEPS].reverse().find((z) => z < zoom) ?? ZOOM_STEPS[0];
}

/** The saved settings, with anything missing or invalid replaced by the default. */
export function loadPrefs(storage: ThemeStorage | undefined = browserStorage()): Prefs {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const s = JSON.parse(raw) as Partial<Record<keyof Prefs, unknown>>;
    const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
    return {
      openBarnOnLaunch: bool(s.openBarnOnLaunch, DEFAULT_PREFS.openBarnOnLaunch),
      spellcheck: bool(s.spellcheck, DEFAULT_PREFS.spellcheck),
      formattingMarks: bool(s.formattingMarks, DEFAULT_PREFS.formattingMarks),
      zoom: ZOOM_STEPS.includes(s.zoom as (typeof ZOOM_STEPS)[number]) ? (s.zoom as number) : DEFAULT_PREFS.zoom,
      paper: s.paper === "a4" || s.paper === "letter" ? s.paper : DEFAULT_PREFS.paper,
      marginInches: MARGIN_CHOICES.includes(s.marginInches as (typeof MARGIN_CHOICES)[number])
        ? (s.marginInches as number)
        : DEFAULT_PREFS.marginInches,
      mathAutocomplete: bool(s.mathAutocomplete, DEFAULT_PREFS.mathAutocomplete),
      mathItalicVariables: bool(s.mathItalicVariables, DEFAULT_PREFS.mathItalicVariables),
      mathUprightFunctions: bool(s.mathUprightFunctions, DEFAULT_PREFS.mathUprightFunctions),
      focusDim: bool(s.focusDim, DEFAULT_PREFS.focusDim),
    };
  } catch {
    // Storage can throw, or hold something that isn't JSON. Use the defaults.
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: Prefs, storage: ThemeStorage | undefined = browserStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Not saving is fine; it still works for this session.
  }
}
