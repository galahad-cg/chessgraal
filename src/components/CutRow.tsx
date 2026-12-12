import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, type ReactNode } from "react";

/** Frames a row that scrolls sideways and marks the sides where it goes on (data-cut), where a chevron takes over. */
export default function CutRow({ className, children }: { className: string; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const mark = useCallback(() => {
    const host = frame.current;
    const row = host?.firstElementChild;
    if (!host || !row?.firstElementChild || !row.lastElementChild) return;
    const box = row.getBoundingClientRect();
    const cut = [
      row.firstElementChild.getBoundingClientRect().left < box.left - 1 && "l",
      row.lastElementChild.getBoundingClientRect().right > box.right + 1 && "r",
    ].filter(Boolean).join(" ");
    if (cut) host.dataset.cut = cut; else delete host.dataset.cut;
  }, []);
  // Measured at every render (the chips change with the trap) and when the row is resized.
  useLayoutEffect(() => {
    mark();
    const row = frame.current?.firstElementChild;
    if (!row || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(mark);
    observer.observe(row);
    return () => observer.disconnect();
  });
  return (
    <div ref={frame} className={`cut-row ${className}`} onScrollCapture={mark}>
      {children}
      <span className="cut-row-more is-left" aria-hidden="true"><ChevronLeft size={16} /></span>
      <span className="cut-row-more is-right" aria-hidden="true"><ChevronRight size={16} /></span>
    </div>
  );
}
