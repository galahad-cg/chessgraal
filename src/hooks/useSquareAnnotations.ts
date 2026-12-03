import { useCallback, useState } from "react";

/** Squares annotated by right click (red highlight, Chess.com style); a left click clears them. */
export function useSquareAnnotations() {
  const [annotatedSquares, setAnnotatedSquares] = useState<Set<string>>(() => new Set());

  const toggleSquareAnnotation = useCallback((square: string) => {
    setAnnotatedSquares((prev) => {
      const next = new Set(prev);
      if (next.has(square)) next.delete(square);
      else next.add(square);
      return next;
    });
  }, []);

  const clearAnnotations = useCallback(() => {
    setAnnotatedSquares((prev) => (prev.size > 0 ? new Set() : prev));
  }, []);

  return { annotatedSquares, toggleSquareAnnotation, clearAnnotations };
}
