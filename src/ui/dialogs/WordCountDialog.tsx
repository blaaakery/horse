// Tools ▸ Word and Character Count…: for the whole note and for the selection.
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { countCharacters, countWords } from "../../editor/stats";
import { Modal } from "../Modal";

interface Counts {
  words: number;
  characters: number;
  noSpaces: number;
  paragraphs: number;
  formulas: number;
}

function count(doc: PMNode, from: number, to: number): Counts {
  const text = doc.textBetween(from, to, "\n", " ");
  let paragraphs = 0;
  let formulas = 0;
  doc.nodesBetween(from, to, (n) => {
    if (n.isTextblock && n.textContent.trim() !== "") paragraphs++;
    if (n.type.name === "inlineMath" || n.type.name === "displayMath") formulas++;
  });
  return {
    words: countWords(text),
    characters: countCharacters(text),
    noSpaces: countCharacters(text.replace(/\s/g, "")),
    paragraphs,
    formulas,
  };
}

export function WordCountDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { doc, selection } = editor.state;
  const all = count(doc, 0, doc.content.size);
  const sel = selection.empty ? null : count(doc, selection.from, selection.to);
  const rows: [string, keyof Counts][] = [
    ["Words", "words"],
    ["Characters", "characters"],
    ["Characters without spaces", "noSpaces"],
    ["Paragraphs", "paragraphs"],
    ["Formulas", "formulas"],
  ];
  return (
    <Modal title="Word and Character Count" onClose={onClose}>
      <table className="modal__table">
        <thead>
          <tr>
            <th />
            {sel && <th>Selection</th>}
            <th>Document</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, key]) => (
            <tr key={key}>
              <td>{label}</td>
              {sel && <td>{sel[key].toLocaleString()}</td>}
              <td>{all[key].toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}
