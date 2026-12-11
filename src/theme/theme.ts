// Which theme is active, and switching between them.
//
// The active theme is a `data-theme` attribute on <html>. CSS picks the
// matching variables, so switching is one attribute change with no re-render.
import { THEMES, tokens, type ThemeName } from "./tokens";

const STORAGE_KEY = "noted.theme";

/** Minimal slice of localStorage, so tests can pass a fake. */
export interface ThemeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** window.localStorage, or undefined if the browser blocks access to it. */
export function browserStorage(): ThemeStorage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function isTheme(value: unknown): value is ThemeName {
  return THEMES.includes(value as ThemeName);
}

/** The saved theme, or the default (dark) if nothing valid is saved. */
export function loadTheme(storage: ThemeStorage | undefined): ThemeName {
  try {
    const saved = storage?.getItem(STORAGE_KEY);
    if (isTheme(saved)) return saved;
  } catch {
    // Storage can throw (private mode, blocked). Fall back to the default.
  }
  return tokens.default;
}

export function saveTheme(storage: ThemeStorage | undefined, theme: ThemeName): void {
  try {
    storage?.setItem(STORAGE_KEY, theme);
  } catch {
    // Not saving is fine; the theme still applies for this session.
  }
}

export function nextTheme(theme: ThemeName): ThemeName {
  return theme === "dark" ? "light" : "dark";
}

export function applyTheme(theme: ThemeName, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = theme;
}
