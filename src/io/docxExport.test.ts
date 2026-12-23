import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { halfPoints, hexColor, toDocx, type PictureRequest } from "./docxExport";
import { readImage, dataUrlBytes } from "./docxImages";
import { PNG_URL, SAMPLE, node, p, text } from "./exportSample";
import { wellFormed } from "./xmlCheck";

const png = dataUrlBytes(PNG_URL)!;
const prefs = { paper: "a4" as const, marginInches: 0.75 };

async function build(doc = SAMPLE, picture = async (r: PictureRequest) => (r.kind === "graph" ? { png, width: 624, height: 336 } : null)) {
  const zip = unzipSync(await toDocx(doc, "Kepler & co", { prefs, picture, now: new Date("2026-12-22T10:00:00Z") }));
  const read = (name: string) => strFromU8(zip[name]);
  return { zip, read, body: read("word/document.xml") };
}

/** The text of each paragraph, equations included. */
const lines = (body: string) =>
  [...body.matchAll(/<w:p>.*?<\/w:p>|<w:p\/>/g)].map((m) => [...m[0].matchAll(/<(?:w|m):t(?: [^>]*)?>([^<]*)</g)].map((t) => t[1]).join(""));

describe("Word export", () => {
  it("is a complete package: every part is well-formed XML, typed and linked", async () => {
    const { zip, read } = await build();
    const names = Object.keys(zip);
    for (const name of ["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml", "word/numbering.xml", "word/settings.xml", "word/comments.xml", "docProps/core.xml", "word/_rels/document.xml.rels"]) {
      expect(names).toContain(name);
    }
    for (const name of names.filter((n) => /\.(xml|rels)$/.test(n))) expect(wellFormed(read(name)), name).toBe(true);
    const types = read("[Content_Types].xml");
    for (const name of names.filter((n) => n.startsWith("word/") && n.endsWith(".xml"))) expect(types).toContain(`PartName="/${name}"`);
    for (const name of names.filter((n) => n.startsWith("word/media/"))) expect(types).toContain(`Extension="${name.split(".").pop()}"`);

    const rels = [...read("word/_rels/document.xml.rels").matchAll(/Id="(\w+)" Type="[^"]*\/(\w+)" Target="([^"]*)"( TargetMode="External")?/g)];
    expect(new Set(rels.map((r) => r[1])).size).toBe(rels.length);
    for (const [, , , target, external] of rels) if (!external) expect(names).toContain(`word/${target}`);
    for (const [, id] of read("word/document.xml").matchAll(/r:(?:id|embed)="(\w+)"/g)) expect(rels.map((r) => r[1])).toContain(id);
    expect(read("docProps/core.xml")).toContain("<dc:title>Kepler &amp; co</dc:title>");
  });

  it("uses real heading styles, horse's body style and the page setup from the settings", async () => {
    const { read, body } = await build();
    for (const style of ["Heading1", "Heading2", "Heading3", "Quote"]) expect(body).toContain(`<w:pStyle w:val="${style}"/>`);
    const styles = read("word/styles.xml");
    expect(styles).toContain('w:ascii="STIX Two Text"');
    expect(styles).toContain('<w:sz w:val="24"/>');
    expect(styles).toContain('w:before="0" w:after="0"');
    expect(body).toContain('<w:pgSz w:w="11909" w:h="16834"/>');
    expect(body).toContain('w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"');
  });

  it("writes formulas as Word equations, numbered ones with the number on a right tab", async () => {
    const { body } = await build();
    expect(body.match(/<m:oMath>/g)!.length).toBe(5);
    expect(body).toContain("<m:oMathPara>");
    expect(body).toMatch(/<w:tab w:val="center" w:pos="\d+"\/><w:tab w:val="right" w:pos="\d+"\/>.*?<m:oMath>.*?<\/m:oMath><w:r><w:tab\/><w:t>\(1\)<\/w:t>/);
    expect(lines(body).some((l) => l.endsWith("(2)"))).toBe(true);
    expect(lines(body)).toContain("Planets move in ellipses with e<1. See (1).".replace("<", "&lt;"));
    expect(body).not.toContain("placeholder");
  });

  it("carries every character mark and paragraph setting", async () => {
    const { body, read } = await build();
    for (const part of [
      "<w:b/>", "<w:i/>", "<w:strike/>", '<w:u w:val="single"/>', '<w:vertAlign w:val="subscript"/>', '<w:vertAlign w:val="superscript"/>',
      'w:ascii="Courier New"', '<w:sz w:val="32"/>', '<w:color w:val="C9211E"/>', 'w:fill="FFFF00"', "<w:br/>", "<w:tab/>",
      '<w:jc w:val="center"/>', 'w:left="720"', 'w:line="480"', 'w:before="144"', 'w:after="288"',
    ]) {
      expect(body, part).toContain(part);
    }
    expect(body).toContain("next</w:t><w:tab/>");
    expect(body).toContain("line &lt;&amp;&gt;");
    expect(body).toContain("<w:hyperlink r:id=");
    expect(read("word/_rels/document.xml.rels")).toContain('Target="https://example.org/a%20b?x=1&amp;y=2" TargetMode="External"');
  });

  it("makes one Word comment for one commented stretch", async () => {
    const { body, read } = await build();
    expect(read("word/comments.xml").match(/<w:comment /g)).toHaveLength(1);
    expect(read("word/comments.xml")).toContain("with the Sun</w:t></w:r></w:p><w:p>");
    for (const tag of ["commentRangeStart", "commentRangeEnd", "commentReference"]) expect(body.split(tag)).toHaveLength(2);
    expect(body.indexOf("commentRangeStart")).toBeLessThan(body.indexOf("ellipses"));
    expect(body.indexOf("commentRangeEnd")).toBeGreaterThan(body.indexOf("> with <"));
  });

  it("writes nested lists that restart numbering, and checklists with boxes", async () => {
    const { body, read } = await build();
    expect(body).toContain('<w:ilvl w:val="1"/>');
    expect(new Set([...body.matchAll(/<w:numId w:val="(\d+)"\/>/g)].map((m) => m[1])).size).toBe(4);
    const numbering = read("word/numbering.xml");
    expect(numbering).toContain('<w:start w:val="3"/>');
    expect(numbering.indexOf("<w:num ")).toBeGreaterThan(numbering.lastIndexOf("<w:abstractNum "));
    expect(lines(body)).toEqual(expect.arrayContaining(["☑done", "☐to do"]));
  });

  it("builds tables with widths, merged cells and a repeating header", async () => {
    const { body } = await build();
    expect(body.match(/<w:gridCol /g)).toHaveLength(3);
    expect(body).toContain('<w:gridCol w:w="1800"/>');
    expect(body).toContain('<w:gridSpan w:val="2"/>');
    expect(body).toContain('<w:vMerge w:val="restart"/>');
    expect(body).toContain("<w:vMerge/>");
    expect(body).toContain("<w:tblHeader/>");
    for (const row of body.match(/<w:tr>.*?<\/w:tr>/g)!) {
      const spans = [...row.matchAll(/<w:tc>.*?<\/w:tc>/g)].map((c) => Number(/gridSpan w:val="(\d+)"/.exec(c[0])?.[1] ?? 1));
      expect(spans.reduce((a, b) => a + b)).toBe(3);
    }
  });

  it("puts in pictures, a page break and a rule, and stands a line in for a picture that failed", async () => {
    const asked: PictureRequest[] = [];
    const { zip, body } = await build(SAMPLE, async (r) => {
      asked.push(r);
      if (r.kind === "diagram") throw new Error("no canvas");
      return { png, width: 624, height: 336 };
    });
    expect(asked.map((r) => r.kind)).toEqual(["graph", "diagram"]);
    expect(Object.keys(zip).filter((n) => n.startsWith("word/media/"))).toHaveLength(2);
    expect(body).toContain('<wp:extent cx="5943600" cy="3200400"/>');
    expect(body).toContain("[diagram]");
    expect(body).toContain('<w:br w:type="page"/>');
    expect(body).toContain("<w:bottom ");

    const none = await build(SAMPLE, async () => null);
    // The graph follows its linked formula.
    expect(lines(none.body)).toContain("[graph: T² = (4π²)/(GM)a³]");
  });

  it("copes with an empty note and with damaged attributes", async () => {
    expect(wellFormed((await build({ type: "doc" })).body)).toBe(true);
    const damaged = {
      type: "doc",
      content: [
        node("heading", { level: "nine", textAlign: 7 }, [text("h", ["textStyle", { color: 5, fontSize: "huge" }], ["link", {}])]),
        node("displayMath", { latex: null, numbered: true }),
        node("table", {}, [node("tableRow", {}, [node("tableCell", { colspan: -3, rowspan: 99, colwidth: "x" })])]),
        node("table", {}, []),
        node("graphBlock", { expressions: "no" }),
        node("image", { src: "https://example.org/x.png" }),
        node("mystery", {}, [p(text("kept"))]),
        node("orderedList", { start: "x" }, [node("listItem", {}, [])]),
      ],
    };
    const { body, read } = await build(damaged, async () => null);
    for (const name of ["word/document.xml", "word/numbering.xml"]) expect(wellFormed(read(name))).toBe(true);
    expect(body).toContain("kept");
    expect(body).toContain("[image: picture]");
  });

  it("reads colors, sizes and picture headers", () => {
    expect(hexColor("#abc")).toBe("AABBCC");
    expect(hexColor("rgb(255, 0, 16)")).toBe("FF0010");
    expect(hexColor("red")).toBeNull();
    expect(halfPoints("10.5pt")).toBe(21);
    expect(halfPoints("16px")).toBe(24);
    expect(halfPoints("large")).toBeNull();
    expect(readImage(png)).toMatchObject({ type: "png", width: 1, height: 1 });
    expect(readImage(new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 3, 0, 4, 1, 1, 0x11, 0]))).toMatchObject({ type: "jpeg", width: 4, height: 3 });
  });
});
