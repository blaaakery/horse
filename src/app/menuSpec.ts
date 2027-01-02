// The menu bar, as plain data. nativeMenu.ts turns this into real Tauri menus.
// MENU is the one for this computer: macOS has the "horse" and "Window" menus
// and Windows puts what matters in them under File, Tools and Help.
// Keeping it as data means tests can check it (no duplicate shortcuts,
// ⌘M kept free for Math Mode) without opening a window.
//
// "stub" items are shown but disabled: they're placeholders for later
// milestones, so the menu already has Writer's shape.
import type { ActionId } from "../editor/actions";
import type { ThemeName } from "../theme/tokens";
import { isMac } from "../platform";

export type NativeItem =
  | "About"
  | "Services"
  | "Hide"
  | "HideOthers"
  | "ShowAll"
  | "Quit"
  | "Cut"
  | "Copy"
  | "Paste"
  | "SelectAll"
  | "CloseWindow"
  | "Zoom"
  | "BringAllToFront";

/** App-level commands (not editor commands). Handled in useAppMenu.ts. */
export type AppCommandId =
  | "window.minimize"
  | "file.startCenter"
  | "file.new"
  | "file.open"
  | "file.save"
  | "file.saveAs"
  | "file.exportPdf"
  | "file.exportLatex"
  | "view.sidebar"
  | "view.navigator"
  | "app.quit"
  | "app.settings"
  | "file.print"
  | "edit.find"
  | "view.formattingMarks"
  | "view.zoomIn"
  | "view.zoomOut"
  | "view.zoomReset"
  | "view.fullScreen"
  | "insert.image"
  | "insert.table"
  | "insert.specialCharacter"
  | "insert.hyperlink"
  | "insert.comment"
  | "format.character"
  | "format.paragraph"
  | "format.pageStyle"
  | "math.copyLatex"
  | "math.dictionary"
  | "tools.wordCount"
  | "tools.spelling"
  | "file.newFromTemplate"
  | "file.saveAsTemplate"
  | "file.exportDocx"
  | "file.exportMarkdown"
  | "view.scratch"
  | "view.structure"
  | "view.toolbar"
  | "view.symbols"
  | "insert.reference"
  | "math.copyImage"
  | "math.toScratch"
  | "tools.focusTimer"
  | "help.guide"
  | "help.shortcuts"
  | "help.newVersions"
  | "help.report"
  | "help.notices";

export type MenuEntry =
  | { type: "action"; action: ActionId } // label and shortcut come from ACTIONS
  | { type: "command"; id: AppCommandId; label: string; shortcut?: string }
  | { type: "theme"; theme: ThemeName; label: string } // a checkmark item
  | { type: "recent"; label: string } // a submenu that fills itself from the recent-documents list
  | { type: "stub"; label: string; shortcut?: string; milestone: number }
  | { type: "native"; item: NativeItem; label?: string }
  | { type: "separator" }
  | { type: "submenu"; label: string; items: MenuEntry[] };

export interface TopMenu {
  label: string;
  items: MenuEntry[];
  /** macOS adds the window list to the "window" menu and a search field to "help". */
  role?: "window" | "help";
}

/** ⌘M toggles Math Mode (MATH_INPUT.md), so Minimize can't use it. Must match ACTIONS.mathMode. */
export const MATH_MODE_SHORTCUT = "CmdOrCtrl+M";

const sep: MenuEntry = { type: "separator" };
const act = (action: ActionId): MenuEntry => ({ type: "action", action });
const command = (id: AppCommandId, label: string, shortcut?: string): MenuEntry => ({
  type: "command",
  id,
  label,
  shortcut,
});

/** What macOS puts first: the app's own menu. */
const APP_MENU: TopMenu = {
  label: "horse",
  items: [
    { type: "native", item: "About", label: "About horse" },
    sep,
    command("app.settings", "Settings…", "CmdOrCtrl+Comma"),
    sep,
    { type: "native", item: "Services" },
    sep,
    { type: "native", item: "Hide", label: "Hide horse" },
    { type: "native", item: "HideOthers" },
    { type: "native", item: "ShowAll" },
    sep,
    // Not the native Quit: ours asks about unsaved changes first.
    command("app.quit", "Quit horse", "CmdOrCtrl+Q"),
  ],
};

const WINDOW_MENU: TopMenu = {
  label: "Window",
  role: "window",
  items: [
    // Custom, not native: the native Minimize item takes ⌘M, which is Math Mode.
    { type: "command", id: "window.minimize", label: "Minimize" },
    { type: "native", item: "Zoom" },
    sep,
    { type: "native", item: "BringAllToFront" },
  ],
};

export const menuFor = (mac: boolean): TopMenu[] => [
  ...(mac ? [APP_MENU] : []),
  {
    label: "File",
    items: [
      command("file.startCenter", "Barn", "CmdOrCtrl+Shift+O"),
      sep,
      command("file.new", "New", "CmdOrCtrl+N"),
      command("file.newFromTemplate", "New from Template…", "CmdOrCtrl+Alt+N"),
      command("file.open", "Open…", "CmdOrCtrl+O"),
      { type: "recent", label: "Recent Documents" },
      sep,
      command("file.save", "Save", "CmdOrCtrl+S"),
      command("file.saveAs", "Save As…", "CmdOrCtrl+Shift+S"),
      command("file.saveAsTemplate", "Save as Template…"),
      sep,
      {
        type: "submenu",
        label: "Export",
        items: [
          command("file.exportPdf", "PDF…", "CmdOrCtrl+Shift+D"),
          command("file.exportDocx", "Word (.docx)…"),
          command("file.exportLatex", "LaTeX (.tex)…"),
          command("file.exportMarkdown", "Markdown (.md)…"),
        ],
      },
      command("file.print", "Print…", "CmdOrCtrl+P"),
      sep,
      mac ? { type: "native", item: "CloseWindow" } : command("app.quit", "Exit", "CmdOrCtrl+Q"),
    ],
  },
  {
    label: "Edit",
    items: [
      act("undo"),
      act("redo"),
      sep,
      // Native items, so copy and paste work everywhere, not just in the editor.
      { type: "native", item: "Cut" },
      { type: "native", item: "Copy" },
      { type: "native", item: "Paste" },
      { type: "native", item: "SelectAll" },
      sep,
      command("edit.find", "Find & Replace…", "CmdOrCtrl+F"),
    ],
  },
  {
    label: "View",
    items: [
      command("view.formattingMarks", "Formatting Marks", "CmdOrCtrl+F10"),
      sep,
      {
        type: "submenu",
        label: "Appearance",
        items: [
          { type: "theme", theme: "dark", label: "Dark" },
          { type: "theme", theme: "light", label: "Light" },
        ],
      },
      sep,
      command("view.structure", "Structure Pane", "CmdOrCtrl+Alt+1"),
      command("view.scratch", "Scratch Pane", "CmdOrCtrl+Alt+2"),
      command("view.sidebar", "Sidebar", "CmdOrCtrl+Alt+S"),
      command("view.navigator", "Navigator", "F5"),
      command("view.symbols", "Symbols"),
      command("view.toolbar", "Formatting Toolbar", "CmdOrCtrl+Alt+T"),
      sep,
      command("view.zoomIn", "Zoom In", "CmdOrCtrl+Equal"),
      command("view.zoomOut", "Zoom Out", "CmdOrCtrl+Minus"),
      command("view.zoomReset", "Actual Size"),
      sep,
      command("view.fullScreen", "Full Screen", mac ? "Ctrl+CmdOrCtrl+F" : "F11"),
    ],
  },
  {
    label: "Insert",
    items: [
      act("inlineFormula"),
      act("displayFormula"),
      act("graph"),
      act("diagram"),
      sep,
      command("insert.image", "Image…"),
      command("insert.table", "Table…"),
      command("insert.specialCharacter", "Special Character…"),
      command("insert.hyperlink", "Hyperlink…", "CmdOrCtrl+K"),
      command("insert.reference", "Equation Reference…"),
      command("insert.comment", "Comment…", "CmdOrCtrl+Alt+C"),
      sep,
      act("pageBreak"),
      act("horizontalRule"),
    ],
  },
  {
    label: "Format",
    items: [
      {
        type: "submenu",
        label: "Text",
        items: [
          act("bold"),
          act("italic"),
          act("underline"),
          act("strike"),
          sep,
          act("superscript"),
          act("subscript"),
        ],
      },
      {
        type: "submenu",
        label: "Align Text",
        items: [act("alignLeft"), act("alignCenter"), act("alignRight"), act("alignJustify")],
      },
      {
        type: "submenu",
        label: "Lists",
        items: [act("bulletList"), act("orderedList"), act("checklist"), sep, act("indent"), act("outdent")],
      },
      {
        type: "submenu",
        label: "Paragraph Style",
        items: [act("styleDefault"), act("styleH1"), act("styleH2"), act("styleH3"), act("styleQuote")],
      },
      sep,
      act("clearFormatting"),
      sep,
      command("format.character", "Character…"),
      command("format.paragraph", "Paragraph…"),
      command("format.pageStyle", "Page Style…"),
    ],
  },
  {
    label: "Math",
    items: [
      act("mathMode"),
      act("mathLock"),
      sep,
      act("inlineFormula"),
      act("displayFormula"),
      sep,
      act("numberEquation"),
      command("insert.reference", "Insert Equation Reference…"),
      command("math.toScratch", "Work Out in Scratch", "CmdOrCtrl+Alt+Enter"),
      sep,
      command("math.copyLatex", "Copy as LaTeX", "CmdOrCtrl+Shift+C"),
      command("math.copyImage", "Copy as Image", "CmdOrCtrl+Alt+Shift+C"),
      sep,
      command("math.dictionary", "Math Dictionary"),
    ],
  },
  {
    label: "Table",
    items: [
      command("insert.table", "Insert Table…"),
      sep,
      act("tableRowAbove"),
      act("tableRowBelow"),
      act("tableColumnBefore"),
      act("tableColumnAfter"),
      sep,
      act("tableDeleteRow"),
      act("tableDeleteColumn"),
      act("tableDelete"),
      sep,
      act("tableMergeCells"),
      act("tableSplitCell"),
      act("tableHeaderRow"),
    ],
  },
  {
    label: "Tools",
    items: [
      command("tools.wordCount", "Word and Character Count…"),
      command("tools.spelling", "Check Spelling While Typing"),
      command("tools.focusTimer", "Focus Timer…"),
      sep,
      command("app.settings", "Options…", mac ? undefined : "CmdOrCtrl+Comma"),
    ],
  },
  ...(mac ? [WINDOW_MENU] : []),
  {
    label: "Help",
    role: "help",
    items: [
      command("help.guide", "horse Help"),
      command("math.dictionary", "Math Input Guide"),
      command("help.shortcuts", "Keyboard Shortcuts"),
      sep,
      // These two open a page in your browser; horse itself never goes online.
      command("help.newVersions", "Look for a New Version"),
      command("help.report", "Report a Problem"),
      sep,
      command("help.notices", "Third-Party Notices"),
      ...(mac ? [] : [sep, { type: "native", item: "About", label: "About horse" } satisfies MenuEntry]),
    ],
  },
];

export const MENU: TopMenu[] = menuFor(isMac);

/** Every entry in the menu, depth first (for tests and lookups). */
export function allEntries(menus: TopMenu[] = MENU): MenuEntry[] {
  const out: MenuEntry[] = [];
  const walk = (items: MenuEntry[]) => {
    for (const e of items) {
      out.push(e);
      if (e.type === "submenu") walk(e.items);
    }
  };
  menus.forEach((m) => walk(m.items));
  return out;
}
