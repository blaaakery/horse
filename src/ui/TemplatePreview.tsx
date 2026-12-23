// A small picture of a template's first page: its own content, typeset at page
// size and scaled down. Only what's needed to tell templates apart at a glance.
import type { JSONContent } from "@tiptap/core";
import { memo, type CSSProperties, type ReactNode } from "react";
import { Formula } from "./Formula";

/** Enough to fill the picture; the rest of a long template would never be seen. */
const BLOCKS_SHOWN = 14;

const children = (node: JSONContent): ReactNode => (node.content ?? []).map((n, i) => <Block key={i} node={n} />);

function Block({ node }: { node: JSONContent }): ReactNode {
  const latex = String(node.attrs?.latex ?? "").replace(/\\placeholder\{\}/g, "\\square");
  switch (node.type) {
    case "text":
      return node.marks?.some((m) => m.type === "bold") ? <b>{node.text}</b> : node.text;
    case "inlineMath":
      return <Formula latex={latex} />;
    case "displayMath":
      return (
        <div className="mini__math">
          <Formula latex={`\\displaystyle ${latex}`} />
        </div>
      );
    case "heading":
      return <div className={`mini__h${Number(node.attrs?.level) || 1}`}>{children(node)}</div>;
    case "paragraph":
      return <div className="mini__p">{children(node)}</div>;
    case "table":
      return (
        <table>
          <tbody>{(node.content ?? []).slice(0, BLOCKS_SHOWN).map((row, i) => <Block key={i} node={row} />)}</tbody>
        </table>
      );
    case "tableRow":
      return <tr>{children(node)}</tr>;
    case "tableHeader":
    case "tableCell": {
      const width = (node.attrs?.colwidth as number[] | undefined)?.[0];
      const Cell = node.type === "tableHeader" ? "th" : "td";
      return <Cell style={width ? { width } : undefined}>{children(node)}</Cell>;
    }
    case "bulletList":
      return <ul>{children(node)}</ul>;
    case "orderedList":
      return <ol>{children(node)}</ol>;
    case "listItem":
      return <li>{children(node)}</li>;
    case "taskList":
      return <div>{children(node)}</div>;
    case "taskItem":
      return (
        <div className="mini__task">
          <span className="mini__box" />
          <div>{children(node)}</div>
        </div>
      );
    case "horizontalRule":
      return <hr />;
    case "image":
      return <img alt="" src={String(node.attrs?.src ?? "")} />;
    default:
      return <div>{children(node)}</div>;
  }
}

export const TemplatePreview = memo(function TemplatePreview({ content }: { content: JSONContent }) {
  const blocks = content.content ?? [];
  const breakAt = blocks.findIndex((n) => n.type === "pageBreak");
  const firstPage = blocks.slice(0, Math.min(BLOCKS_SHOWN, breakAt < 0 ? BLOCKS_SHOWN : breakAt));
  return (
    <span className="mini user-text" aria-hidden="true" style={{ "--mini-scale": 0.29 } as CSSProperties}>
      <div className="mini__page">
        {firstPage.map((n, i) => (
          <Block key={i} node={n} />
        ))}
      </div>
    </span>
  );
});
