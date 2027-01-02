// Every editor command that has a label and/or a shortcut, in one table.
//
// Why one table: the same command shows up in three places: the native menu,
// the toolbar tooltip, and the editor's keyboard shortcut. Defining it once
// means a shortcut can't say ⌘⇧X in the menu and ⌘⇧S in the tooltip.
//
// Shortcuts use Tauri's accelerator syntax ("CmdOrCtrl+Shift+X"). See
// shortcuts.ts for turning that into ⌘⇧X and into ProseMirror's "Mod-Shift-x".
import type { Editor } from "@tiptap/core";
import { applyParagraphStyle, type ParagraphStyleId } from "./format";
import { isMac } from "../platform";

export interface EditorAction {
  label: string;
  shortcut?: string;
  run: (editor: Editor) => boolean;
}

const style = (id: ParagraphStyleId) => (e: Editor) => {
  applyParagraphStyle(e, id);
  return true;
};

export const ACTIONS = {
  undo: { label: "Undo", shortcut: "CmdOrCtrl+Z", run: (e) => e.chain().focus().undo().run() },
  redo: { label: "Redo", shortcut: isMac ? "CmdOrCtrl+Shift+Z" : "CmdOrCtrl+Y", run: (e) => e.chain().focus().redo().run() },

  bold: { label: "Bold", shortcut: "CmdOrCtrl+B", run: (e) => e.chain().focus().toggleBold().run() },
  italic: { label: "Italic", shortcut: "CmdOrCtrl+I", run: (e) => e.chain().focus().toggleItalic().run() },
  underline: { label: "Underline", shortcut: "CmdOrCtrl+U", run: (e) => e.chain().focus().toggleUnderline().run() },
  // ⌘⇧S is Save As on a Mac, so strikethrough uses ⌘⇧X (as in Google Docs).
  strike: { label: "Strikethrough", shortcut: "CmdOrCtrl+Shift+X", run: (e) => e.chain().focus().toggleStrike().run() },
  // Writer's keys. TipTap's defaults (⌘. and ⌘,) clash with Cancel and Settings.
  superscript: {
    label: "Superscript",
    shortcut: "CmdOrCtrl+Shift+P",
    run: (e) => e.chain().focus().toggleSuperscript().run(),
  },
  subscript: {
    label: "Subscript",
    shortcut: "CmdOrCtrl+Shift+B",
    run: (e) => e.chain().focus().toggleSubscript().run(),
  },
  clearFormatting: {
    label: "Clear Direct Formatting",
    shortcut: "CmdOrCtrl+Backslash",
    run: (e) => e.chain().focus().unsetAllMarks().run(),
  },

  alignLeft: { label: "Align Left", shortcut: "CmdOrCtrl+Shift+L", run: (e) => e.chain().focus().setTextAlign("left").run() },
  alignCenter: { label: "Align Center", shortcut: "CmdOrCtrl+Shift+E", run: (e) => e.chain().focus().setTextAlign("center").run() },
  alignRight: { label: "Align Right", shortcut: "CmdOrCtrl+Shift+R", run: (e) => e.chain().focus().setTextAlign("right").run() },
  alignJustify: { label: "Justified", shortcut: "CmdOrCtrl+Shift+J", run: (e) => e.chain().focus().setTextAlign("justify").run() },

  bulletList: {
    label: "Unordered List",
    shortcut: "CmdOrCtrl+Shift+Digit8",
    run: (e) => e.chain().focus().toggleBulletList().run(),
  },
  orderedList: {
    label: "Ordered List",
    shortcut: "CmdOrCtrl+Shift+Digit7",
    run: (e) => e.chain().focus().toggleOrderedList().run(),
  },
  checklist: {
    label: "Checklist",
    shortcut: "CmdOrCtrl+Shift+Digit9",
    run: (e) => e.chain().focus().toggleTaskList().run(),
  },
  indent: { label: "Increase Indent", shortcut: "CmdOrCtrl+BracketRight", run: (e) => e.chain().focus().indent().run() },
  outdent: { label: "Decrease Indent", shortcut: "CmdOrCtrl+BracketLeft", run: (e) => e.chain().focus().outdent().run() },

  // Writer's paragraph style keys: ⌘0 body text, ⌘1–3 headings.
  styleDefault: { label: "Default Paragraph Style", shortcut: "CmdOrCtrl+Digit0", run: style("default") },
  styleH1: { label: "Heading 1", shortcut: "CmdOrCtrl+Digit1", run: style("h1") },
  styleH2: { label: "Heading 2", shortcut: "CmdOrCtrl+Digit2", run: style("h2") },
  styleH3: { label: "Heading 3", shortcut: "CmdOrCtrl+Digit3", run: style("h3") },
  styleQuote: { label: "Quotations", run: style("quote") },

  horizontalRule: { label: "Horizontal Line", run: (e) => e.chain().focus().setHorizontalRule().run() },

  // Math (MATH_INPUT.md). ⌘M toggles; Insert ▸ Inline Formula always makes a new field.
  mathMode: { label: "Math Mode", shortcut: "CmdOrCtrl+M", run: (e) => e.commands.toggleMathMode() },
  // The toolbar's Σ Math Lock button: math stays on until it's clicked again (D-030).
  mathLock: { label: "Math Lock", run: (e) => e.commands.toggleMathLock() },
  inlineFormula: { label: "Inline Formula", run: (e) => e.chain().focus().insertInlineMath().run() },
  displayFormula: { label: "Display Formula", run: (e) => e.chain().focus().insertDisplayMath().run() },
  graph: { label: "Graph", run: (e) => e.chain().focus().insertGraph().run() },

  diagram: { label: "Diagram", run: (e) => e.chain().focus().insertDiagram().run() },
  numberEquation: { label: "Number This Equation", shortcut: "CmdOrCtrl+Shift+N", run: (e) => e.commands.toggleEquationNumber() },
  pageBreak: { label: "Page Break", shortcut: "CmdOrCtrl+Shift+Enter", run: (e) => e.chain().focus().insertPageBreak().run() },

  // Table menu (TipTap's table extension). Each does nothing outside a table.
  tableRowAbove: { label: "Insert Row Above", run: (e) => e.chain().focus().addRowBefore().run() },
  tableRowBelow: { label: "Insert Row Below", run: (e) => e.chain().focus().addRowAfter().run() },
  tableColumnBefore: { label: "Insert Column Before", run: (e) => e.chain().focus().addColumnBefore().run() },
  tableColumnAfter: { label: "Insert Column After", run: (e) => e.chain().focus().addColumnAfter().run() },
  tableDeleteRow: { label: "Delete Row", run: (e) => e.chain().focus().deleteRow().run() },
  tableDeleteColumn: { label: "Delete Column", run: (e) => e.chain().focus().deleteColumn().run() },
  tableDelete: { label: "Delete Table", run: (e) => e.chain().focus().deleteTable().run() },
  tableMergeCells: { label: "Merge Cells", run: (e) => e.chain().focus().mergeCells().run() },
  tableSplitCell: { label: "Split Cell", run: (e) => e.chain().focus().splitCell().run() },
  tableHeaderRow: { label: "Header Row", run: (e) => e.chain().focus().toggleHeaderRow().run() },
} satisfies Record<string, EditorAction>;

export type ActionId = keyof typeof ACTIONS;

export function action(id: ActionId): EditorAction {
  return ACTIONS[id];
}
