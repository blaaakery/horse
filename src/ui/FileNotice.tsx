// One quiet line at the bottom of the window for something you should know
// but needn't act on (a kept copy was made). Not a dialog: it never takes the
// caret or stops your typing.
import "./FileNotice.css";

export function FileNotice({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div className="file-notice" role="status">
      <span className="file-notice__text">
        {/* The names in quotes are yours: they keep their capitals. */}
        {text.split(/(“[^”]*”)/).map((part, i) => (i % 2 ? <span key={i} className="user-text">{part}</span> : part))}
      </span>
      <button type="button" className="file-notice__ok" onMouseDown={(e) => e.preventDefault()} onClick={onClose}>
        OK
      </button>
    </div>
  );
}
