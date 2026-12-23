// Which card an arrow key goes to. Pure, from the items' boxes on screen, so
// it works across the pick-up row, the stall tiles and a grid of any width.
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type Arrow = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown";

export const isArrow = (key: string): key is Arrow =>
  key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown";

/** The index to move to from `from` (-1: nothing has the keyboard yet). `boxes` are in reading order. */
export function nextItem(boxes: readonly Box[], from: number, key: Arrow): number {
  if (boxes.length === 0) return -1;
  if (from < 0) return 0;
  if (key === "ArrowLeft") return Math.max(0, from - 1);
  if (key === "ArrowRight") return Math.min(boxes.length - 1, from + 1);
  const here = boxes[from];
  const down = key === "ArrowDown";
  const centre = (b: Box) => b.left + b.width / 2;
  // Items wholly below (or above) this one; then the nearest row; then the closest sideways.
  const beyond = boxes
    .map((box, index) => ({ box, index }))
    .filter(({ box }) => (down ? box.top >= here.top + here.height - 1 : box.top + box.height <= here.top + 1));
  if (beyond.length === 0) return from;
  const edge = (b: Box) => (down ? b.top : -(b.top + b.height));
  const row = Math.min(...beyond.map((i) => edge(i.box)));
  return beyond
    .filter((i) => edge(i.box) - row < 8)
    .sort((a, b) => Math.abs(centre(a.box) - centre(here)) - Math.abs(centre(b.box) - centre(here)))[0].index;
}
