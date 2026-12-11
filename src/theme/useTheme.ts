import { useCallback, useEffect, useState } from "react";
import { applyTheme, browserStorage, loadTheme, nextTheme, saveTheme } from "./theme";
import type { ThemeName } from "./tokens";

// Also switch the native macOS title bar and traffic lights between light and
// dark. Outside Tauri (e.g. `npm run dev` in a browser) this is skipped.
async function syncNativeWindow(theme: ThemeName): Promise<void> {
  if (!("__TAURI_INTERNALS__" in window)) return;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().setTheme(theme);
}

export function useTheme(): { theme: ThemeName; setTheme: (t: ThemeName) => void; toggleTheme: () => void } {
  const [theme, setTheme] = useState<ThemeName>(() => loadTheme(browserStorage()));

  useEffect(() => {
    applyTheme(theme);
    saveTheme(browserStorage(), theme);
    syncNativeWindow(theme).catch((err: unknown) => {
      console.warn("Could not set native window theme", err);
    });
  }, [theme]);

  const toggleTheme = useCallback(() => setTheme(nextTheme), []);
  return { theme, setTheme, toggleTheme };
}
