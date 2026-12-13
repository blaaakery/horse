// The macOS menu bar, as plain data. nativeMenu.ts turns this into real Tauri
// menus. Keeping it as data means tests can check it (no duplicate shortcuts,
// ⌘M kept free for Math Mode) without opening a window.
//
// "stub" items are shown but disabled: they're placeholders for later
// milestones, so the menu already has Writer's shape.
import type { ActionId } from "../editor/actions";
import type { ThemeName } from "../theme/tokens";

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
  | "view.sidebar"
  | "view.navigator"
  | "app.quit";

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
const stub = (label: string, milestone: number, shortcut?: string): MenuEntry => ({
  type: "stub",
  label,
  milestone,
  shortcut,
});

export const MENU: TopMenu[] = [
  {
    label: "noted",
    items: [
      { type: "native", item: "About", label: "About noted" },
      sep,
      stub("Settings…", 3, "CmdOrCtrl+Comma"),
      sep,
      { type: "native", item: "Services" },
      sep,
      { type: "native", item: "Hide", label: "Hide noted" },
      { type: "native", item: "HideOthers" },
      { type: "native", item: "ShowAll" },
      sep,
      // Not the native Quit: ours asks about unsaved changes first.
      command("app.quit", "Quit noted", "CmdOrCtrl+Q"),
    ],
  },
  {
    label: "File",
    items: [
      command("file.startCenter", "Start Center", "CmdOrCtrl+Shift+O"),
      sep,
      command("file.new", "New", "CmdOrCtrl+N"),
      command("file.open", "Open…", "CmdOrCtrl+O"),
      { type: "recent", label: "Recent Documents" },
      sep,
      command("file.save", "Save", "CmdOrCtrl+S"),
      command("file.saveAs", "Save As…", "CmdOrCtrl+Shift+S"),
      sep,
      command("file.exportPdf", "Export as PDF…"),
      stub("Print…", 3, "CmdOrCtrl+P"),
      sep,
      { type: "native", item: "CloseWindow" },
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
      stub("Find & Replace…", 4, "CmdOrCtrl+F"),
    ],
  },
  {
    label: "View",
    items: [
      stub("Formatting Marks", 5),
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
      command("view.sidebar", "Sidebar", "CmdOrCtrl+Alt+S"),
      command("view.navigator", "Navigator", "F5"),
      sep,
      stub("Zoom In", 5, "CmdOrCtrl+Equal"),
      stub("Zoom Out", 5, "CmdOrCtrl+Minus"),
      sep,
      stub("Full Screen", 5),
    ],
  },
  {
    label: "Insert",
    items: [
      act("inlineFormula"),
      stub("Display Formula", 2),
      stub("Graph", 6),
      stub("Diagram", 7),
      sep,
      stub("Image…", 3),
      stub("Table…", 4),
      stub("Special Character…", 4),
      stub("Hyperlink…", 4, "CmdOrCtrl+K"),
      stub("Comment", 4),
      sep,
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
        items: [act("bulletList"), act("orderedList"), sep, act("indent"), act("outdent")],
      },
      {
        type: "submenu",
        label: "Paragraph Style",
        items: [act("styleDefault"), act("styleH1"), act("styleH2"), act("styleH3"), act("styleQuote")],
      },
      sep,
      act("clearFormatting"),
      sep,
      stub("Character…", 4),
      stub("Paragraph…", 4),
      stub("Page Style…", 4),
    ],
  },
  {
    label: "Math",
    items: [
      act("mathMode"),
      sep,
      act("inlineFormula"),
      stub("Display Formula", 2),
      sep,
      stub("Copy as LaTeX", 5),
      sep,
      stub("Autocomplete Commands…", 2),
    ],
  },
  {
    label: "Table",
    items: [stub("Insert Table…", 4)],
  },
  {
    label: "Tools",
    items: [stub("Word and Character Count", 4), stub("Spelling…", 4), sep, stub("Options…", 3)],
  },
  {
    label: "Window",
    role: "window",
    items: [
      // Custom, not native: the native Minimize item takes ⌘M, which is Math Mode.
      { type: "command", id: "window.minimize", label: "Minimize" },
      { type: "native", item: "Zoom" },
      sep,
      { type: "native", item: "BringAllToFront" },
    ],
  },
  {
    label: "Help",
    role: "help",
    items: [stub("noted Help", 3), stub("Math Input Guide", 2), stub("Keyboard Shortcuts", 4)],
  },
];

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
