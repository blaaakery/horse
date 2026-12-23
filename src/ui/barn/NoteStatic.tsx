// A note drawn as plain, still HTML: what the barn's page miniatures show.
// It uses the page's own styles (Note.css), so a miniature is a true small
// copy of the first page. No editor and no math fields: formulas are
// MathLive's static markup. Attributes come from a file, so anything missing
// or odd is skipped.
import type { JSONContent } from "@tiptap/core";
import type { CSSProperties, ReactNode } from "react";
import { readDiagram } from "../../diagram/model";
import { readGraph } from "../../graph/graphModel";
import { INDENT_STEP_IN, clampIndent } from "../../editor/indent";
import { DiagramView } from "../DiagramView";
import { Formula } from "../Formula";
import { GraphView } from "../GraphView";

/** A page holds about this many blocks at most; the rest would be cut off anyway. */
const MAX_BLOCKS = 45;

/** What's numbered or linked across the note, gathered once. */
interface Context {
  /** mathId → LaTeX, for graphs that follow a formula. */
  latex: Map<string, string>;
  /** mathId → equation number. */
  numbers: Map<string, number>;
  /** How many numbered equations have been drawn so far. */
  count: number;
}

const text = (v: unknown): string => (typeof v === "string" ? v : "");

function gather(node: JSONContent, ctx: Context, n: { count: number }): void {
  const id = text(node.attrs?.mathId);
  if (id) ctx.latex.set(id, text(node.attrs?.latex));
  if (node.type === "displayMath" && node.attrs?.numbered === true) {
    n.count++;
    if (id) ctx.numbers.set(id, n.count);
  }
  node.content?.forEach((child) => gather(child, ctx, n));
}

function marked(node: JSONContent, key: number): ReactNode {
  let out: ReactNode = node.text ?? "";
  for (const mark of node.marks ?? []) {
    const a = mark.attrs ?? {};
    switch (mark.type) {
      case "bold":
        out = <strong>{out}</strong>;
        break;
      case "italic":
        out = <em>{out}</em>;
        break;
      case "underline":
        out = <u>{out}</u>;
        break;
      case "strike":
        out = <s>{out}</s>;
        break;
      case "superscript":
        out = <sup>{out}</sup>;
        break;
      case "subscript":
        out = <sub>{out}</sub>;
        break;
      case "highlight":
        out = <mark style={{ backgroundColor: text(a.color) || undefined }}>{out}</mark>;
        break;
      case "textStyle":
        out = (
          <span
            style={{ color: text(a.color) || undefined, fontSize: text(a.fontSize) || undefined, fontFamily: text(a.fontFamily) || undefined }}
          >
            {out}
          </span>
        );
        break;
      case "link":
        out = <a>{out}</a>;
        break;
      case "comment":
        out = <span className="comment">{out}</span>;
        break;
    }
  }
  return <span key={key}>{out}</span>;
}

function blockStyle(attrs: Record<string, unknown>): CSSProperties {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const space = (v: unknown) => (num(v) === null ? undefined : `${num(v)}in`);
  const indent = clampIndent(num(attrs.indent) ?? 0);
  return {
    textAlign: (text(attrs.textAlign) || undefined) as CSSProperties["textAlign"],
    marginLeft: indent ? `${indent * INDENT_STEP_IN}in` : undefined,
    lineHeight: num(attrs.lineSpacing) ?? undefined,
    marginTop: space(attrs.spaceAbove),
    marginBottom: space(attrs.spaceBelow),
  };
}

function render(node: JSONContent, key: number, ctx: Context): ReactNode {
  const attrs = node.attrs ?? {};
  const kids = () => (node.content ?? []).slice(0, MAX_BLOCKS).map((child, i) => render(child, i, ctx));
  switch (node.type) {
    case "text":
      return marked(node, key);
    case "paragraph":
      return (
        <p key={key} style={blockStyle(attrs)}>
          {node.content?.length ? kids() : <br />}
        </p>
      );
    case "heading": {
      const Tag = `h${attrs.level === 1 || attrs.level === 2 ? attrs.level : 3}` as "h1" | "h2" | "h3";
      return (
        <Tag key={key} style={blockStyle(attrs)}>
          {kids()}
        </Tag>
      );
    }
    case "hardBreak":
      return <br key={key} />;
    case "inlineMath":
      return (
        <span key={key} className="math-inline">
          <Formula latex={text(attrs.latex)} />
        </span>
      );
    case "displayMath": {
      const n = attrs.numbered === true ? ++ctx.count : null;
      return (
        <div key={key} className="math-display thumb-math">
          <Formula latex={text(attrs.latex)} />
          {n !== null && <span className="thumb-math__number">({n})</span>}
        </div>
      );
    }
    case "equationRef":
      return <span key={key}>({ctx.numbers.get(text(attrs.target)) ?? "?"})</span>;
    case "bulletList":
      return <ul key={key}>{kids()}</ul>;
    case "orderedList":
      return (
        <ol key={key} start={typeof attrs.start === "number" ? attrs.start : 1}>
          {kids()}
        </ol>
      );
    case "listItem":
      return <li key={key}>{kids()}</li>;
    case "taskList":
      return (
        <ul key={key} data-type="taskList">
          {kids()}
        </ul>
      );
    case "taskItem":
      return (
        <li key={key} data-checked={attrs.checked === true}>
          <label>
            <input type="checkbox" checked={attrs.checked === true} readOnly tabIndex={-1} />
          </label>
          <div>{kids()}</div>
        </li>
      );
    case "blockquote":
      return <blockquote key={key}>{kids()}</blockquote>;
    case "horizontalRule":
      return <hr key={key} />;
    case "table":
      return (
        <table key={key}>
          <tbody>{kids()}</tbody>
        </table>
      );
    case "tableRow":
      return <tr key={key}>{kids()}</tr>;
    case "tableCell":
    case "tableHeader": {
      const Cell = node.type === "tableCell" ? "td" : "th";
      return (
        <Cell key={key} colSpan={Number(attrs.colspan) || 1} rowSpan={Number(attrs.rowspan) || 1}>
          {kids()}
        </Cell>
      );
    }
    case "image":
      // Only pictures carried inside the note: never fetch anything.
      return text(attrs.src).startsWith("data:image/") ? (
        <img key={key} className="note-image" src={text(attrs.src)} alt="" />
      ) : null;
    case "graphBlock": {
      const graph = readGraph(attrs);
      const latex = graph.expressions.map((e) => ({ ...e, latex: (e.source && ctx.latex.get(e.source)) || e.latex }));
      return <GraphView key={key} graph={graph} latex={latex} />;
    }
    case "diagramBlock":
      return <DiagramView key={key} diagram={readDiagram(attrs)} />;
    default:
      return node.content ? <div key={key}>{kids()}</div> : null;
  }
}

/** The first page's worth of a note. */
export function NoteStatic({ content }: { content: JSONContent }) {
  const ctx: Context = { latex: new Map(), numbers: new Map(), count: 0 };
  gather(content, ctx, { count: 0 });
  const blocks = content.content ?? [];
  const end = blocks.findIndex((b) => b.type === "pageBreak");
  const page = blocks.slice(0, Math.min(end < 0 ? blocks.length : end, MAX_BLOCKS));
  return <>{page.map((block, i) => render(block, i, ctx))}</>;
}
