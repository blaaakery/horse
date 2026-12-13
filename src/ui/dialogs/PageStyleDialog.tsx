// Format ▸ Page Style…: paper size and margins. Used on screen, by Print and by Export as PDF.
import { useState } from "react";
import { MARGIN_CHOICES, PAPER, type PaperSize, type Prefs } from "../../app/prefs";
import { Field, Modal } from "../Modal";

export function PageStyleDialog({ prefs, onPrefs, onClose }: { prefs: Prefs; onPrefs: (p: Prefs) => void; onClose: () => void }) {
  const [paper, setPaper] = useState<PaperSize>(prefs.paper);
  const [margin, setMargin] = useState(prefs.marginInches);
  const apply = () => {
    onPrefs({ ...prefs, paper, marginInches: margin });
    onClose();
  };
  return (
    <Modal title="Page Style" onClose={onClose} confirm={{ label: "OK", onConfirm: apply }}>
      <Field label="Paper">
        <select aria-label="Paper" value={paper} onChange={(e) => setPaper(e.target.value as PaperSize)}>
          {(Object.keys(PAPER) as PaperSize[]).map((p) => (
            <option key={p} value={p}>
              {PAPER[p].label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Margins">
        <select aria-label="Margins" value={margin} onChange={(e) => setMargin(Number(e.target.value))}>
          {MARGIN_CHOICES.map((m) => (
            <option key={m} value={m}>
              {m} in
            </option>
          ))}
        </select>
      </Field>
      <p className="modal__note">Applies to every horse: on screen, when printing, and in PDFs.</p>
    </Modal>
  );
}
