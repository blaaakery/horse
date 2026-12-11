import type { ThemeName } from "../theme/tokens";
import "./StatusBar.css";

interface Props {
  theme: ThemeName;
  onToggleTheme: () => void;
}

/**
 * The 22 px bar at the bottom of the window. Milestone 1 fills in page count,
 * word count, mode and zoom. The theme button is temporary: its real home is
 * View ▸ Appearance in the native menu (Milestone 1).
 */
export function StatusBar({ theme, onToggleTheme }: Props) {
  return (
    <footer className="statusbar">
      <span className="statusbar__cell">Page 1 of 1</span>
      <span className="statusbar__cell">Default Page Style</span>
      <span className="statusbar__cell">English (USA)</span>
      <button
        type="button"
        className="statusbar__button"
        onClick={onToggleTheme}
        title="Switch between dark and light appearance"
      >
        Appearance: {theme === "dark" ? "Dark" : "Light"}
      </button>
    </footer>
  );
}
