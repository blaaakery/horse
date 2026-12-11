import type { DocumentStats } from "../editor/useDocumentStats";
import { formatCount } from "../editor/stats";
import "./StatusBar.css";

/**
 * The 22 px bar at the bottom of the window, laid out like Writer's.
 * Mode and zoom arrive with Milestone 2 and later.
 */
export function StatusBar({ stats }: { stats: DocumentStats }) {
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
    </footer>
  );
}
