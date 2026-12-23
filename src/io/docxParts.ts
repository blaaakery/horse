// The fixed XML around a Word document's text: styles that look like horse's
// page (design/tokens.json: STIX Two Text 12 pt, no space between paragraphs),
// list numbering, settings, comments and the package's table of contents.
// Word is strict about the order of elements, so keep it as written.
import { DEFAULT_FONT } from "../editor/format";
import { xml } from "./xml";

export const NAMESPACES =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

export const part = (root: string, inner: string): string =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<${root} ${NAMESPACES}>${inner}</${root}>`;

const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

export interface Relationship {
  id: string;
  /** The last word of the relationship type: "styles", "image", "hyperlink"… */
  type: string;
  target: string;
  external?: boolean;
}

export function relationships(list: Relationship[]): string {
  const items = list
    .map((r) => {
      const type = r.type === "core-properties" ? "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" : `${REL}/${r.type}`;
      return `<Relationship Id="${r.id}" Type="${type}" Target="${xml(r.target)}"${r.external ? ' TargetMode="External"' : ""}/>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items}</Relationships>`;
}

const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml";

export function contentTypes(comments: boolean): string {
  const override = (name: string, type: string) => `<Override PartName="${name}" ContentType="${type}"/>`;
  const word = (name: string, kind: string) => override(`/word/${name}.xml`, `${WORD}.${kind}+xml`);
  const defaults = Object.entries({
    rels: "application/vnd.openxmlformats-package.relationships+xml",
    xml: "application/xml",
    png: "image/png",
    jpeg: "image/jpeg",
    gif: "image/gif",
  })
    .map(([ext, type]) => `<Default Extension="${ext}" ContentType="${type}"/>`)
    .join("");
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    defaults +
    word("document", "document.main") +
    word("styles", "styles") +
    word("numbering", "numbering") +
    word("settings", "settings") +
    (comments ? word("comments", "comments") : "") +
    override("/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml") +
    "</Types>"
  );
}

export function coreProperties(title: string, when: Date): string {
  const date = `${when.toISOString().slice(0, 19)}Z`;
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    `<dc:title>${xml(title)}</dc:title><dc:creator>horse</dc:creator>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${date}</dcterms:created>` +
    "</cp:coreProperties>"
  );
}

export const fonts = (name: string): string =>
  `<w:rFonts w:ascii="${xml(name)}" w:hAnsi="${xml(name)}" w:cs="${xml(name)}"/>`;

const style = (id: string, name: string, pPr: string, rPr: string, extra = '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>') =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${extra}<w:qFormat/><w:pPr>${pPr}</w:pPr><w:rPr>${rPr}</w:rPr></w:style>`;

/** Heading sizes in half-points: horse's 24, 18 and 16 px. */
const HEADINGS = [36, 27, 24];
/** Line height 1.5, as "at least" so a tall formula makes its line taller instead of being cut off. */
export const BODY_LINE = 360;

export function stylesXml(): string {
  const headings = HEADINGS.map((size, i) =>
    style(
      `Heading${i + 1}`,
      `heading ${i + 1}`,
      `<w:keepNext/><w:spacing w:before="245" w:after="115" w:line="${Math.round(size * 13)}" w:lineRule="atLeast"/><w:outlineLvl w:val="${i}"/>`,
      `<w:b/><w:bCs/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`,
    ),
  ).join("");
  return part(
    "w:styles",
    `<w:docDefaults><w:rPrDefault><w:rPr>${fonts(DEFAULT_FONT)}<w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault>` +
      `<w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="${BODY_LINE}" w:lineRule="atLeast"/></w:pPr></w:pPrDefault></w:docDefaults>` +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      headings +
      style("Quote", "Quote", '<w:pBdr><w:left w:val="single" w:sz="6" w:space="14" w:color="B0B0B0"/></w:pBdr><w:ind w:left="288"/>', "") +
      '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="2A6099"/><w:u w:val="single"/></w:rPr></w:style>',
  );
}

/** Text indent per list level (0.25 in, the page's list padding), in twips. */
export const LIST_STEP = 360;

export interface ListInstance {
  numId: number;
  ordered: boolean;
  start: number;
  level: number;
}

/**
 * Numbering: all bullet lists share one definition; each numbered list gets its
 * own, so it starts over (or at its own number) in every program that opens it,
 * including ones that ignore Word's restart setting.
 */
export function numberingXml(lists: ListInstance[]): string {
  const level = (i: number, format: string, text: string, start = 1) =>
    `<w:lvl w:ilvl="${i}"><w:start w:val="${start}"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/>` +
    `<w:pPr><w:ind w:left="${LIST_STEP * (i + 1)}" w:hanging="${LIST_STEP}"/></w:pPr></w:lvl>`;
  const nine = (make: (i: number) => string) => Array.from({ length: 9 }, (_, i) => make(i)).join("");
  const abstract = (id: number, levels: string) => `<w:abstractNum w:abstractNumId="${id}">${levels}</w:abstractNum>`;
  const bullets = abstract(0, nine((i) => level(i, "bullet", "•◦▪"[i % 3])));
  const numbers = lists
    .filter((l) => l.ordered)
    .map((l) =>
      abstract(l.numId, nine((i) => level(i, ["decimal", "lowerLetter", "lowerRoman"][i % 3], `%${i + 1}.`, i === l.level ? l.start : 1))),
    )
    .join("");
  const nums = lists
    .map((l) => `<w:num w:numId="${l.numId}"><w:abstractNumId w:val="${l.ordered ? l.numId : 0}"/></w:num>`)
    .join("");
  return part("w:numbering", bullets + numbers + nums);
}

export function settingsXml(): string {
  return part(
    "w:settings",
    '<w:defaultTabStop w:val="720"/>' +
      '<m:mathPr><m:mathFont m:val="Cambria Math"/><m:smallFrac m:val="0"/><m:dispDef/><m:defJc m:val="centerGroup"/></m:mathPr>',
  );
}

export function commentsXml(comments: string[]): string {
  const items = comments
    .map((text, id) => {
      const paragraphs = text
        .split("\n")
        .map((line) => `<w:p><w:r><w:t xml:space="preserve">${xml(line)}</w:t></w:r></w:p>`)
        .join("");
      return `<w:comment w:id="${id}" w:author="horse" w:initials="h">${paragraphs}</w:comment>`;
    })
    .join("");
  return part("w:comments", items);
}
