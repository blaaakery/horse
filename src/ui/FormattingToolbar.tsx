import type { ReactNode } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { ACTIONS, type ActionId } from "../editor/actions";
import { useMathLock } from "../editor/useMathMode";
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
import { tooltip } from "../editor/shortcuts";
import { ColorButton, ComboBox, Separator, ToolButton } from "./controls";
import { Icon, type IconName } from "./icons";
import "./FormattingToolbar.css";

const ALIGN: readonly { value: Alignment; action: ActionId; icon: IconName }[] = [
  { value: "left", action: "alignLeft", icon: "alignLeft" },
  { value: "center", action: "alignCenter", icon: "alignCenter" },
  { value: "right", action: "alignRight", icon: "alignRight" },
  { value: "justify", action: "alignJustify", icon: "alignJustify" },
];

const STYLE_OPTIONS = PARAGRAPH_STYLES.map((s) => ({ value: s.id, label: s.label }));
const FONT_OPTIONS = FONTS.map((f) => ({ value: f, label: f }));
const SIZE_OPTIONS = FONT_SIZES.map((s) => ({ value: s, label: formatSize(s) }));

/** A toolbar button for an editor action: label, shortcut and command all come from ACTIONS. */
function ActionButton(props: { editor: Editor; action: ActionId; pressed?: boolean; wide?: boolean; children: ReactNode }) {
  const a = ACTIONS[props.action];
  return (
    <ToolButton
      label={a.label}
      title={tooltip(a)}
      pressed={props.pressed}
      wide={props.wide}
      onClick={() => a.run(props.editor)}
    >
      {props.children}
    </ToolButton>
  );
}

/** Writer's Formatting toolbar, 32 px tall, ending with the Math Mode toggle. */
export function FormattingToolbar({ editor }: { editor: Editor }) {
  const locked = useMathLock(editor);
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
      <ActionButton editor={editor} action="bold" pressed={s.bold}>
        <b className="fmtbar__glyph">B</b>
      </ActionButton>
      <ActionButton editor={editor} action="italic" pressed={s.italic}>
        <i className="fmtbar__glyph fmtbar__glyph--serif">I</i>
      </ActionButton>
      <ActionButton editor={editor} action="underline" pressed={s.underline}>
        <u className="fmtbar__glyph">U</u>
      </ActionButton>
      <ActionButton editor={editor} action="strike" pressed={s.strike}>
        <s className="fmtbar__glyph">S</s>
      </ActionButton>
      <ActionButton editor={editor} action="superscript" pressed={s.superscript}>
        <span className="fmtbar__script">
          x<sup>2</sup>
        </span>
      </ActionButton>
      <ActionButton editor={editor} action="subscript" pressed={s.subscript}>
        <span className="fmtbar__script">
          x<sub>2</sub>
        </span>
      </ActionButton>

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
        <ActionButton key={a.value} editor={editor} action={a.action} pressed={s.align === a.value}>
          <Icon name={a.icon} />
        </ActionButton>
      ))}

      <Separator />
      <ActionButton editor={editor} action="bulletList" pressed={s.bulletList}>
        <Icon name="bulletList" />
      </ActionButton>
      <ActionButton editor={editor} action="orderedList" pressed={s.orderedList}>
        <Icon name="orderedList" />
      </ActionButton>
      <ActionButton editor={editor} action="indent">
        <Icon name="indent" />
      </ActionButton>
      <ActionButton editor={editor} action="outdent">
        <Icon name="outdent" />
      </ActionButton>

      <Separator />
      {/* The math lock (D-030): pressed while it's on, and math stays on until it's clicked again.
          (⌘M is still the one-formula toggle. The mode itself shows in the status bar and the page pane.) */}
      <ActionButton editor={editor} action="mathLock" pressed={locked} wide>
        <span className="fmtbar__sigma user-text" aria-hidden="true">
          Σ
        </span>
        Math Mode
      </ActionButton>
    </div>
  );
}
