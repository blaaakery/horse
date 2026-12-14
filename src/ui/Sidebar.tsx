// The right sidebar (DESIGN.md item 7, mockup Main.dc.html): a 250 px panel
// for the chosen deck, and a 30 px strip of deck buttons at the far right.
// Milestone 4 fills the decks one at a time; for now each shows what it will hold.
import type { LiveOutline } from "../editor/useOutline";
import { Icon, type IconName } from "./icons";
import type { DictionaryEntry } from "../math/dictionary";
import type { Editor } from "@tiptap/react";
import type { Mode } from "../editor/mathMode";
import type { Prefs } from "../app/prefs";
import { MathDictionary } from "./MathDictionary";
import { PropertiesDeck } from "./PropertiesDeck";
import { StylesDeck } from "./StylesDeck";
import { Navigator, type JumpTarget } from "./Navigator";
import { ToolButton } from "./controls";
import "./Sidebar.css";

export type DeckId = "properties" | "styles" | "navigator" | "math";

export const DECKS: { id: DeckId; label: string; icon: IconName; coming: string }[] = [
  { id: "properties", label: "Properties", icon: "properties", coming: "" },
  { id: "styles", label: "Styles", icon: "styles", coming: "" },
  { id: "navigator", label: "Navigator", icon: "navigator", coming: "" },
  { id: "math", label: "Math", icon: "math", coming: "" },
];

export function Sidebar(props: {
  deck: DeckId;
  onDeck: (deck: DeckId) => void;
  outline: LiveOutline;
  onJump: (target: JumpTarget) => void;
  /** A click in the Math deck's dictionary. */
  onInsertMath: (entry: DictionaryEntry) => void;
  /** For the Properties deck. */
  editor: Editor | null;
  mode: Mode;
  prefs: Prefs;
  onPrefs: (p: Prefs) => void;
}) {
  const current = DECKS.find((d) => d.id === props.deck) ?? DECKS[0];
  return (
    <div className="sidebar">
      <aside className="sidebar__deck" aria-label={`${current.label} deck`}>
        <h2 className="sidebar__title">{current.label}</h2>
        {current.id === "navigator" ? (
          <Navigator live={props.outline} onJump={props.onJump} />
        ) : current.id === "properties" && props.editor ? (
          <PropertiesDeck editor={props.editor} mode={props.mode} prefs={props.prefs} onPrefs={props.onPrefs} />
        ) : current.id === "styles" && props.editor ? (
          <StylesDeck editor={props.editor} />
        ) : current.id === "math" ? (
          <MathDictionary onInsert={props.onInsertMath} />
        ) : (
          <p className="sidebar__empty">{current.coming}</p>
        )}
      </aside>
      <nav className="sidebar__tabs" aria-label="Sidebar decks">
        {DECKS.map((d) => (
          <ToolButton key={d.id} label={d.label} pressed={d.id === props.deck} onClick={() => props.onDeck(d.id)}>
            <Icon name={d.icon} />
          </ToolButton>
        ))}
      </nav>
    </div>
  );
}
