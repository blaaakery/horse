// The right sidebar (DESIGN.md item 7, mockup Main.dc.html): a 250 px panel
// for the chosen deck, and a 30 px strip of deck buttons at the far right.
// Milestone 4 fills the decks one at a time; for now each shows what it will hold.
import type { LiveOutline } from "../editor/useOutline";
import { Icon, type IconName } from "./icons";
import { Navigator, type JumpTarget } from "./Navigator";
import { ToolButton } from "./controls";
import "./Sidebar.css";

export type DeckId = "properties" | "styles" | "navigator" | "math";

export const DECKS: { id: DeckId; label: string; icon: IconName; coming: string }[] = [
  { id: "properties", label: "Properties", icon: "properties", coming: "Character, paragraph, math and page settings will live here." },
  { id: "styles", label: "Styles", icon: "styles", coming: "Paragraph styles will live here." },
  { id: "navigator", label: "Navigator", icon: "navigator", coming: "" },
  { id: "math", label: "Math", icon: "math", coming: "Math symbols and commands will live here." },
];

export function Sidebar(props: {
  deck: DeckId;
  onDeck: (deck: DeckId) => void;
  outline: LiveOutline;
  onJump: (target: JumpTarget) => void;
}) {
  const current = DECKS.find((d) => d.id === props.deck) ?? DECKS[0];
  return (
    <div className="sidebar">
      <aside className="sidebar__deck" aria-label={`${current.label} deck`}>
        <h2 className="sidebar__title">{current.label}</h2>
        {current.id === "navigator" ? (
          <Navigator live={props.outline} onJump={props.onJump} />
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
