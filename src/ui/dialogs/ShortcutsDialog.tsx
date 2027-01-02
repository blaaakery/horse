// Help ▸ Keyboard Shortcuts: every menu shortcut, read from the menu itself,
// plus the Math Mode keys, so this list can't drift from what the keys do.
import { ACTIONS, type EditorAction } from "../../editor/actions";
import { formatAccelerator } from "../../editor/shortcuts";
import { MENU, type MenuEntry } from "../../app/menuSpec";
import { Modal } from "../Modal";
import { keyText } from "../../platform";

const MATH_KEYS: [string, string][] = [
  ["$", "start a formula"],
  ["$$", "display formula (at the start of a line)"],
  ["Space / Tab", "next slot; at the end, leave the formula"],
  ["⇧Space / ⇧Tab", "previous slot"],
  ["Enter / Esc", "leave the formula"],
  ["← / → at an edge", "leave the formula that way"],
  ["⌘↵", "copy the formula to a new line below"],
  ["⌘↑", "select the structure around the caret"],
  ["@", "in text: point at an equation"],
];

function rows(items: MenuEntry[]): [string, string][] {
  return items.flatMap((e): [string, string][] => {
    if (e.type === "submenu") return rows(e.items);
    if (e.type === "action") {
      const a = ACTIONS[e.action] as EditorAction;
      return a.shortcut ? [[a.label, formatAccelerator(a.shortcut)]] : [];
    }
    if (e.type === "command" && e.shortcut) return [[e.label, formatAccelerator(e.shortcut)]];
    return [];
  });
}

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const seen = new Set<string>();
  const groups = MENU.map((m) => ({
    menu: m.label,
    rows: rows(m.items).filter(([label]) => !seen.has(label) && seen.add(label)),
  })).filter((g) => g.rows.length > 0);
  return (
    <Modal title="Keyboard Shortcuts" onClose={onClose} wide>
      <table className="modal__table">
        <tbody>
          {groups.map((g) => [
            <tr key={g.menu}>
              <th colSpan={2}>{g.menu}</th>
            </tr>,
            ...g.rows.map(([label, keys]) => (
              <tr key={`${g.menu}-${label}`}>
                <td>{label.replace(/…$/, "")}</td>
                <td className="user-text">{keys}</td>
              </tr>
            )),
          ])}
          <tr>
            <th colSpan={2}>Math Mode</th>
          </tr>
          {MATH_KEYS.map(([keys, does]) => (
            <tr key={keys}>
              <td>{does}</td>
              <td className="user-text">{keyText(keys)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
