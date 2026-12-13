// Insert ▸ Special Character…: click a character to type it at the caret.
// The dialog stays open so you can pick several.
import { Modal } from "../Modal";

export const CHARACTER_SETS: { name: string; chars: string }[] = [
  { name: "Punctuation", chars: "—–…•·°§¶†‡«»“”‘’‹›¡¿" },
  { name: "Symbols", chars: "©®™℃℉№℗✓✗★☆♥♠♣♦♪" },
  { name: "Currency", chars: "€£¥¢₹₩₽₿" },
  { name: "Arrows", chars: "←→↑↓↔↕⇐⇒⇑⇓⇔↦↺↻" },
  { name: "Math", chars: "±×÷≈≠≤≥∞√∑∏∫∂∆∇∈∉⊂⊃⊆∪∩∀∃¬∧∨∴∵∝≡∅′″" },
  { name: "Fractions and powers", chars: "½⅓⅔¼¾⅛⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻₀₁₂₃₄₅₆₇₈₉" },
  { name: "Greek", chars: "αβγδεζηθικλμνξοπρστυφχψωΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ" },
];

export function SpecialCharacterDialog({ onPick, onClose }: { onPick: (char: string) => void; onClose: () => void }) {
  return (
    <Modal title="Special Characters" onClose={onClose} wide>
      {CHARACTER_SETS.map((set) => (
        <section key={set.name} aria-label={set.name}>
          <p className="modal__note">{set.name}</p>
          <div className="charset">
            {[...set.chars].map((c) => (
              // Keep case: Greek capitals and lower-case are different characters.
              <button key={c} type="button" className="charset__char user-text" title={`Insert ${c}`} onClick={() => onPick(c)}>
                {c}
              </button>
            ))}
          </div>
        </section>
      ))}
    </Modal>
  );
}
