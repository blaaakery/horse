// horse ▸ Settings… (⌘,) and Tools ▸ Options…: changes apply as you make them.
import type { ThemeName } from "../../theme/tokens";
import { ZOOM_STEPS, type Prefs } from "../../app/prefs";
import { Field, Modal } from "../Modal";

interface Props {
  prefs: Prefs;
  onPrefs: (next: Prefs) => void;
  theme: ThemeName;
  onTheme: (theme: ThemeName) => void;
  onClose: () => void;
}

export function SettingsDialog({ prefs, onPrefs, theme, onTheme, onClose }: Props) {
  const set = <K extends keyof Prefs>(key: K, value: Prefs[K]) => onPrefs({ ...prefs, [key]: value });
  return (
    <Modal title="Settings" onClose={onClose}>
      <Field label="Appearance">
        <select aria-label="Appearance" value={theme} onChange={(e) => onTheme(e.target.value as ThemeName)}>
          <option value="dark">Dark</option>
          <option value="light">Light</option>
        </select>
      </Field>
      <Field label="Zoom">
        <select aria-label="Zoom" value={prefs.zoom} onChange={(e) => set("zoom", Number(e.target.value))}>
          {ZOOM_STEPS.map((z) => (
            <option key={z} value={z}>
              {z}%
            </option>
          ))}
        </select>
      </Field>
      <Field label="When horse starts">
        <input
          type="checkbox"
          id="pref-barn"
          checked={prefs.openBarnOnLaunch}
          onChange={(e) => set("openBarnOnLaunch", e.target.checked)}
        />
        <span>open the barn</span>
      </Field>
      <Field label="Spelling">
        <input type="checkbox" checked={prefs.spellcheck} onChange={(e) => set("spellcheck", e.target.checked)} />
        <span>check spelling while typing</span>
      </Field>
      <Field label="Formatting marks">
        <input type="checkbox" checked={prefs.formattingMarks} onChange={(e) => set("formattingMarks", e.target.checked)} />
        <span>show ¶ at the end of paragraphs</span>
      </Field>
    </Modal>
  );
}
