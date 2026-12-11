import { useEditorState, type Editor } from "@tiptap/react";
import {
  FONTS,
  FONT_SIZES,
  PARAGRAPH_STYLES,
  applyFont,
  applyFontSize,
  applyParagraphStyle,
  formatSize,
  readToolbarState,
  sameToolbarState,
  type Alignment,
} from "../editor/format";
import { DEFAULT_FONT_COLOR, DEFAULT_HIGHLIGHT, FONT_COLORS, HIGHLIGHT_COLORS } from "../editor/palette";
import { ColorButton, ComboBox, Separator, ToolButton } from "./controls";
import { Icon, type IconName } from "./icons";
import "./FormattingToolbar.css";

const ALIGN: readonly { value: Alignment; label: string; icon: IconName; shortcut: string }[] = [
  { value: "left", label: "Align Left", icon: "alignLeft", shortcut: "⌘⇧L" },
  { value: "center", label: "Align Center", icon: "alignCenter", shortcut: "⌘⇧E" },
  { value: "right", label: "Align Right", icon: "alignRight", shortcut: "⌘⇧R" },
  { value: "justify", label: "Justified", icon: "alignJustify", shortcut: "⌘⇧J" },
];

const STYLE_OPTIONS = PARAGRAPH_STYLES.map((s) => ({ value: s.id, label: s.label }));
const FONT_OPTIONS = FONTS.map((f) => ({ value: f, label: f }));
const SIZE_OPTIONS = FONT_SIZES.map((s) => ({ value: s, label: formatSize(s) }));

/** Writer's Formatting toolbar, 32 px tall. The Math Mode toggle joins it in Milestone 2. */
export function FormattingToolbar({ editor }: { editor: Editor }) {
  // Re-render only when something the toolbar shows actually changes.
  const s = useEditorState({ editor, selector: ({ editor: e }) => readToolbarState(e), equalityFn: sameToolbarState });
  const run = () => editor.chain().focus();

  return (
    <div className="fmtbar" role="toolbar" aria-label="Formatting">
      <ComboBox
        label="Paragraph Style"
        width={170}
        value={s.style}
        options={STYLE_OPTIONS}
        display={(id) => PARAGRAPH_STYLES.find((p) => p.id === id)?.label ?? ""}
        onChange={(id) => applyParagraphStyle(editor, id)}
      />
      <span className="fmtbar__gap" />
      <ComboBox label="Font Name" width={140} value={s.font} options={FONT_OPTIONS} onChange={(f) => applyFont(editor, f)} />
      <span className="fmtbar__gap" />
      <ComboBox
        label="Font Size"
        width={60}
        value={s.sizePt}
        options={SIZE_OPTIONS}
        display={formatSize}
        onChange={(pt) => applyFontSize(editor, pt)}
      />

      <Separator />
      <ToolButton label="Bold" shortcut="⌘B" pressed={s.bold} onClick={() => run().toggleBold().run()}>
        <b className="fmtbar__glyph">B</b>
      </ToolButton>
      <ToolButton label="Italic" shortcut="⌘I" pressed={s.italic} onClick={() => run().toggleItalic().run()}>
        <i className="fmtbar__glyph fmtbar__glyph--serif">I</i>
      </ToolButton>
      <ToolButton label="Underline" shortcut="⌘U" pressed={s.underline} onClick={() => run().toggleUnderline().run()}>
        <u className="fmtbar__glyph">U</u>
      </ToolButton>
      <ToolButton label="Strikethrough" shortcut="⌘⇧S" pressed={s.strike} onClick={() => run().toggleStrike().run()}>
        <s className="fmtbar__glyph">S</s>
      </ToolButton>
      <ToolButton label="Superscript" shortcut="⌘." pressed={s.superscript} onClick={() => run().toggleSuperscript().run()}>
        <span className="fmtbar__script">
          x<sup>2</sup>
        </span>
      </ToolButton>
      <ToolButton label="Subscript" shortcut="⌘," pressed={s.subscript} onClick={() => run().toggleSubscript().run()}>
        <span className="fmtbar__script">
          x<sub>2</sub>
        </span>
      </ToolButton>

      <Separator />
      <ColorButton
        label="Font Color"
        noneLabel="Automatic"
        colors={FONT_COLORS}
        initial={DEFAULT_FONT_COLOR}
        onApply={(c) => (c ? run().setColor(c).run() : run().unsetColor().run())}
        renderIcon={(c) => (
          <span className="fmtbar__swatch-glyph" style={{ borderBottomColor: c }}>
            A
          </span>
        )}
      />
      <ColorButton
        label="Character Highlighting Color"
        noneLabel="No Fill"
        colors={HIGHLIGHT_COLORS}
        initial={DEFAULT_HIGHLIGHT}
        onApply={(c) => (c ? run().setHighlight({ color: c }).run() : run().unsetHighlight().run())}
        renderIcon={(c) => (
          <span className="fmtbar__swatch-glyph fmtbar__swatch-glyph--small" style={{ borderBottomColor: c }}>
            ab
          </span>
        )}
      />

      <Separator />
      {ALIGN.map((a) => (
        <ToolButton
          key={a.value}
          label={a.label}
          shortcut={a.shortcut}
          pressed={s.align === a.value}
          onClick={() => run().setTextAlign(a.value).run()}
        >
          <Icon name={a.icon} />
        </ToolButton>
      ))}

      <Separator />
      <ToolButton label="Unordered List" shortcut="⌘⇧8" pressed={s.bulletList} onClick={() => run().toggleBulletList().run()}>
        <Icon name="bulletList" />
      </ToolButton>
      <ToolButton label="Ordered List" shortcut="⌘⇧7" pressed={s.orderedList} onClick={() => run().toggleOrderedList().run()}>
        <Icon name="orderedList" />
      </ToolButton>
      <ToolButton label="Increase Indent" onClick={() => run().indent().run()}>
        <Icon name="indent" />
      </ToolButton>
      <ToolButton label="Decrease Indent" onClick={() => run().outdent().run()}>
        <Icon name="outdent" />
      </ToolButton>
    </div>
  );
}
