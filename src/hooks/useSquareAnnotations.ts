import { useCallback, useEffect, useRef, useState } from "react";

/** Colours of a marked square: red alone, else the arrow colour of the key held. Ctrl arrows are red already: Ctrl squares take the orange of the plain arrows. */
const MARK = { plain: "rgba(196, 73, 61, .72)", shift: "rgba(76, 175, 80, .75)", ctrl: "rgba(255, 150, 0, .78)", alt: "rgba(156, 39, 176, .62)" };

/** Same priority as the arrows. On a Mac, Ctrl + click is itself the right click (button 0): it stays plain. */
function markColour(event: MouseEvent): string {
  if (event.altKey) return MARK.alt;
  if (event.shiftKey) return MARK.shift;
  if ((event.ctrlKey && event.button === 2) || event.metaKey) return MARK.ctrl;
  return MARK.plain;
}

/** Squares marked by right click, each with its colour (Chess.com style): the same colour again removes the mark, another one replaces it, a left click clears them all. */
export function useSquareAnnotations() {
  const [annotatedSquares, setAnnotatedSquares] = useState<ReadonlyMap<string, string>>(() => new Map());

  // The board names the square of a right click but not the keys held: they are read just before it.
  const colour = useRef(MARK.plain);
  useEffect(() => {
    const readKeys = (event: MouseEvent) => { colour.current = markColour(event); };
    window.addEventListener("contextmenu", readKeys, true);
    return () => window.removeEventListener("contextmenu", readKeys, true);
  }, []);

  const toggleSquareAnnotation = useCallback((square: string) => {
    const mark = colour.current;
    setAnnotatedSquares((prev) => {
      const next = new Map(prev);
      if (next.get(square) === mark) next.delete(square);
      else next.set(square, mark);
      return next;
    });
  }, []);

  const clearAnnotations = useCallback(() => {
    setAnnotatedSquares((prev) => (prev.size > 0 ? new Map() : prev));
  }, []);

  return { annotatedSquares, toggleSquareAnnotation, clearAnnotations };
}
