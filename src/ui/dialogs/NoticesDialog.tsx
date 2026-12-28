// Help ▸ Third-Party Notices: the licenses of the software and fonts inside
// horse. The text is made by scripts/third-party-notices.mjs and only loaded
// when you open this.
import { useEffect, useState } from "react";
import { Modal } from "../Modal";
import "./NoticesDialog.css";

export function NoticesDialog({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("one moment…");
  useEffect(() => {
    let gone = false;
    import("../../../THIRD-PARTY-NOTICES.txt?raw").then(
      (file) => !gone && setText(file.default),
      () => !gone && setText("Couldn't load the notices."),
    );
    return () => {
      gone = true;
    };
  }, []);
  return (
    <Modal title="Third-Party Notices" onClose={onClose} wide>
      <pre className="notices user-text" tabIndex={0} aria-label="Third-party notices">
        {text}
      </pre>
    </Modal>
  );
}
