// Help ▸ horse Help: the short version of how horse works.
import { Modal } from "../Modal";

export function HelpDialog({ onClose, onMathGuide }: { onClose: () => void; onMathGuide: () => void }) {
  return (
    <Modal title="horse Help" onClose={onClose} wide>
      <p className="modal__note">
        <b>The barn</b> (⇧⌘O, or the barn button at the top left) is where your horses (notes) live. Stalls are folders;
        stalls can even go inside stalls, if you can live with yourself. Drag a horse onto a stall to move it, and
        right-click anything for more.
      </p>
      <p className="modal__note">
        <b>Saving</b> is automatic: a new horse saves itself a couple of seconds after you start typing. ⌘S lets you name
        it and choose where it goes.
      </p>
      <p className="modal__note">
        <b>Math Mode</b>: type <code className="user-text">$</code> (or ⌘M) to start a formula. Type words like{" "}
        <code>int</code>, <code>sqrt</code> or <code>theta</code> and they turn into ∫, √ and θ. Space moves to the next
        slot, and Enter or Esc leaves the formula.
      </p>
      <p className="modal__note">
        <b>Links</b>: ⌘K adds one; ⌘-click a link to open it in your browser.
      </p>
      <p>
        <button type="button" className="modal__button" onClick={onMathGuide}>
          Open the Math Dictionary
        </button>
      </p>
    </Modal>
  );
}
