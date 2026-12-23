// A true miniature of a note's first page: the note laid out at full size and
// shrunk with CSS, so it is always crisp, right in both themes and never stale.
// Only pages near the screen are drawn (100+ notes stay quick).
import { memo, useEffect, useRef, useState } from "react";
import type { NoteCard } from "../../io/library";
import { NoteStatic } from "./NoteStatic";
import "./Thumbnail.css";

export const Thumbnail = memo(function Thumbnail({ card }: { card: NoteCard }) {
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !box.current) return;
    const watch = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: "300px" },
    );
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [near]);

  return (
    <span className="thumb" ref={box} aria-hidden="true" inert>
      {near && (
        <div className="thumb__page note user-text">
          <NoteStatic content={card.content} />
        </div>
      )}
    </span>
  );
});
