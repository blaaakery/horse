// What a template is: a ready-made note. Built-in ones are written in code
// (blocks.ts helpers); yours are saved from a note (store.ts).
import type { JSONContent } from "@tiptap/core";
import type { NoteSymbol } from "../math/symbols";

export interface Template {
  id: string;
  name: string;
  /** One line. */
  description: string;
  content: JSONContent;
  symbols: readonly NoteSymbol[];
}
