import { useEditorState, type Editor } from "@tiptap/react";
import { PARAGRAPH_STYLES, readToolbarState } from "../editor/format";
import type { Mode } from "../editor/mathMode";
import "./PageInfo.css";

/** Short names for the header ("body" fits; "Default Paragraph Style" doesn't). */
const SHORT_STYLE: Record<string, string> = { default: "body", quote: "quote" };

/**
 * The right end of the page pane's header: the paragraph style and font under
 * the caret, and the mode. The mode is one of the three places it always shows
 * (DESIGN.md, "Focus and ADHD-friendly details").
 */
export function PageFacts({ editor, mode }: { editor: Editor; mode: Mode }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const t = readToolbarState(e);
      return { style: t.style, font: t.font, sizePt: t.sizePt };
    },
    equalityFn: (a, b) => !!b && a.style === b.style && a.font === b.font && a.sizePt === b.sizePt,
  });
  const style = SHORT_STYLE[state.style] ?? PARAGRAPH_STYLES.find((s) => s.id === state.style)?.label ?? state.style;
  return (
    <>
      <span>¶ {style}</span>
      <span>
        {state.font} {state.sizePt}
      </span>
      <span className={mode === "math" ? "pageinfo__mode pageinfo__mode--math" : "pageinfo__mode"}>{mode}</span>
    </>
  );
}
