// The TipTap extensions that make up a horse document.
// Math nodes: inlineMath and displayMath.
import type { Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import Highlight from "@tiptap/extension-highlight";
import Strike from "@tiptap/extension-strike";
import Superscript from "@tiptap/extension-superscript";
import Subscript from "@tiptap/extension-subscript";
import { TableKit } from "@tiptap/extension-table";
import { Comment } from "./comment";
import { Find } from "./find";
import { FocusDim } from "./focusDim";
import { DiagramBlock } from "./nodes/DiagramBlock";
import { EquationRef } from "./nodes/EquationRef";
import { KeepBlocks } from "./keepBlocks";
import { PageBreak } from "./pageBreak";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { GraphBlock } from "./nodes/GraphBlock";
import { Image } from "./image";
import { LineSpacing } from "./lineSpacing";
import { LinkClick } from "./linkClick";
import { Indent } from "./indent";
import { InlineMath } from "./nodes/InlineMath";
import { DisplayMath } from "./nodes/DisplayMath";
import { HorseShortcuts } from "./shortcuts";
import { TabKey } from "./tabKey";
import { DragSelect } from "./dragSelect";

export const HEADING_LEVELS = [1, 2, 3] as const;

// These three come with default shortcuts that clash with standard Mac keys:
// ⌘⇧S (Save As), ⌘. (Cancel) and ⌘, (Settings). Their real shortcuts are
// in actions.ts and bound by HorseShortcuts.
const noKeys = { addKeyboardShortcuts: () => ({}) };

export function noteExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [...HEADING_LEVELS] },
      // A plain click on a link must not navigate the app window away: links
      // open in the browser with ⌘-click instead (linkClick.ts).
      link: { openOnClick: false, autolink: true, linkOnPaste: true, defaultProtocol: "https" },
      // Writer has no code blocks or inline code; keep the schema small.
      code: false,
      codeBlock: false,
      strike: false, // added below without its ⌘⇧S shortcut
    }),
    Strike.extend(noKeys),
    TextAlign.configure({
      types: ["heading", "paragraph"],
      alignments: ["left", "center", "right", "justify"],
    }),
    // Font family, size and color. Background color and line height come later
    // (Highlight below is Writer's "Character Highlighting").
    TextStyleKit.configure({ backgroundColor: false, lineHeight: false }),
    Highlight.configure({ multicolor: true }),
    Superscript.extend(noKeys),
    Subscript.extend(noKeys),
    Indent,
    InlineMath,
    DisplayMath,
    HorseShortcuts,
    TabKey,
    DragSelect,
    // Table ▸ / Insert ▸ Table… (resizable columns, like Writer).
    TableKit.configure({ table: { resizable: true } }),
    Comment,
    Image,
    LineSpacing,
    LinkClick,
    Find,
    FocusDim,
    GraphBlock,
    DiagramBlock,
    EquationRef,
    PageBreak,
    KeepBlocks,
    // Format ▸ Lists ▸ Checklist, or type "[ ] " at the start of a line.
    TaskList,
    TaskItem.configure({ nested: true }),
  ];
}
