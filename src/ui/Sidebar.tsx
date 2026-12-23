// The right column (D-029, D-032). One column, one thing at a time: the
// scratch pane, the structure pane, or one of the decks. The strip of tabs at the far right picks
// which; clicking the open one closes the column.
//
// Why one column: the old sidebar sat *beside* the scratch pane, and with both
// open the page was the narrowest thing in the window.
import type { ReactNode } from "react";
import type { LiveOutline } from "../editor/useOutline";
import { Icon, type IconName } from "./icons";
import type { DictionaryEntry } from "../math/dictionary";
import type { Editor } from "@tiptap/react";
import type { Mode } from "../editor/mathMode";
import type { Prefs } from "../app/prefs";
import { MathDictionary } from "./MathDictionary";
import { PropertiesDeck } from "./PropertiesDeck";
import { SymbolsDeck } from "./SymbolsDeck";
import { StylesDeck } from "./StylesDeck";
import { Navigator, type JumpTarget } from "./Navigator";
import { Pane } from "./Pane";
import { ToolButton } from "./controls";
import "./Sidebar.css";

export type DeckId = "properties" | "styles" | "navigator" | "math" | "symbols";
export type ColumnView = "scratch" | "structure" | DeckId;

export const DECKS: { id: DeckId; label: string; icon: IconName }[] = [
  { id: "navigator", label: "Navigator", icon: "navigator" },
  { id: "math", label: "Math", icon: "math" },
  { id: "symbols", label: "Symbols", icon: "symbols" },
  { id: "styles", label: "Styles", icon: "styles" },
  { id: "properties", label: "Properties", icon: "properties" },
];

const TABS: { id: ColumnView; label: string; icon: IconName }[] = [
  { id: "scratch", label: "Scratch", icon: "scratch" },
  { id: "structure", label: "Structure", icon: "structure" },
  ...DECKS,
];

/** The strip of tabs at the window's right edge. Always there, so the column is one click away. */
export function TabStrip({ view, onPick }: { view: ColumnView | null; onPick: (view: ColumnView) => void }) {
  return (
    <nav className="tabstrip" aria-label="Sidebar decks">
      {TABS.map((t) => (
        <ToolButton key={t.id} label={t.label} pressed={t.id === view} onClick={() => onPick(t.id)}>
          <Icon name={t.icon} />
        </ToolButton>
      ))}
    </nav>
  );
}

/** One deck, in the same kind of pane as everything else. */
export function Sidebar(props: {
  deck: DeckId;
  outline: LiveOutline;
  onJump: (target: JumpTarget) => void;
  /** A click in the Math deck's dictionary. */
  onInsertMath: (entry: DictionaryEntry) => void;
  /** For the Properties deck. */
  editor: Editor;
  mode: Mode;
  prefs: Prefs;
  onPrefs: (p: Prefs) => void;
}) {
  const current = DECKS.find((d) => d.id === props.deck) ?? DECKS[0];
  const deck = (): ReactNode => {
    switch (current.id) {
      case "navigator":
        return <Navigator live={props.outline} onJump={props.onJump} />;
      case "properties":
        return <PropertiesDeck editor={props.editor} mode={props.mode} prefs={props.prefs} onPrefs={props.onPrefs} />;
      case "styles":
        return <StylesDeck editor={props.editor} />;
      case "symbols":
        return <SymbolsDeck editor={props.editor} />;
      case "math":
        return <MathDictionary onInsert={props.onInsertMath} />;
    }
  };
  return (
    <Pane name={current.label} className="sidebar">
      <aside className="sidebar__deck" aria-label={`${current.label} deck`}>
        {deck()}
      </aside>
    </Pane>
  );
}
