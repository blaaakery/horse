import type { DocumentStats } from "../editor/useDocumentStats";
import { formatCount } from "../editor/stats";
import type { Mode } from "../editor/mathMode";
import "./StatusBar.css";

/**
 * The 22 px bar at the bottom of the window, laid out like Writer's.
 * The mode cell is one of the three places that always show Text vs Math
 * Mode (DESIGN.md). Zoom arrives later.
 */
export function StatusBar({ stats, mode }: { stats: DocumentStats; mode: Mode }) {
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
      <span className="statusbar__cell" aria-live="polite">
        {mode === "math" ? "Math Mode" : "Text Mode"}
      </span>
    </footer>
  );
}
