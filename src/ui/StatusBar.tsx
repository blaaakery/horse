import type { DocumentStats } from "../editor/useDocumentStats";
import { formatCount } from "../editor/stats";
import type { ThemeName } from "../theme/tokens";
import "./StatusBar.css";

interface Props {
  stats: DocumentStats;
  theme: ThemeName;
  onToggleTheme: () => void;
}

/**
 * The 22 px bar at the bottom of the window, laid out like Writer's.
 * Mode and zoom arrive with Milestone 2 and later. The theme button is
 * temporary: its real home is View ▸ Appearance in the native menu.
 */
export function StatusBar({ stats, theme, onToggleTheme }: Props) {
  return (
    <footer className="statusbar">
      <span className="statusbar__cell">
        Page {stats.page} of {stats.pages}
      </span>
      <span className="statusbar__cell">
        {formatCount(stats.words, "word", "words")},{" "}
        {formatCount(stats.characters, "character", "characters")}
      </span>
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
