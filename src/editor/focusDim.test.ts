import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { earlierBlocks } from "./focusDim";

const schema = new Schema({
  nodes: { doc: { content: "block+" }, paragraph: { group: "block", content: "text*" }, text: {} },
});
const p = (s: string) => schema.node("paragraph", null, s ? [schema.text(s)] : []);
// "ab" is 1..3 (size 4), "cd" 5..7 (size 4), "ef" 9..11
const doc = schema.node("doc", null, [p("ab"), p("cd"), p("ef")]);

describe("earlierBlocks", () => {
  it("lists every top-level block before the caret's", () => {
    expect(earlierBlocks(doc, 10)).toEqual([
      [0, 4],
      [4, 8],
    ]);
    expect(earlierBlocks(doc, 6)).toEqual([[0, 4]]);
  });

  it("is empty in the first block", () => {
    expect(earlierBlocks(doc, 1)).toEqual([]);
  });
});
