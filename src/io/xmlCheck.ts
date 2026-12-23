// A small well-formedness check for the export tests (Node has no XML parser):
// every tag closes in order, attributes are quoted, no bare "<" or "&".
export function wellFormed(source: string): boolean {
  const body = source.replace(/^<\?xml[^>]*\?>\s*/, "");
  const token = /<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>|([^<]+)/gy;
  const stack: string[] = [];
  let roots = 0;
  let end = 0;
  for (let m = token.exec(body); m; m = token.exec(body)) {
    end = token.lastIndex;
    const [, close, open, attrs, selfClosing, chars] = m;
    const loose = chars ?? attrs ?? "";
    if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/.test(loose)) return false;
    if (close && stack.pop() !== close) return false;
    if (open) {
      if (stack.length === 0) roots++;
      if (!selfClosing) stack.push(open);
    }
  }
  return end === body.length && stack.length === 0 && roots === 1;
}
