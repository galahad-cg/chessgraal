import { useMemo } from "react";
import { defaultArrowOptions, useChessboardContext } from "react-chessboard";
import { arrowLine, arrowShape, squareCenter } from "../../lib/arrowGeometry";

/** The library still records the arrows drawn with a right click, `DrawnArrows` draws them: its own are transparent. */
export const HIDDEN_LIBRARY_ARROWS = { ...defaultArrowOptions, opacity: 0, activeOpacity: 0 };

/** Colour of an arrow drawn without any key. */
const PLAIN = defaultArrowOptions.color;
const WIDTH = 0.17;

type Drawn = { uci: string; color: string };

/** The arrows of one colour are painted as one flat shape: where two share a path, the tint does not darken. */
const byColor = <T extends Drawn>(arrows: T[]): [string, T[]][] => [...new Set(arrows.map(({ color }) => color))].map((color) => [color, arrows.filter((arrow) => arrow.color === color)]);

/**
 * The arrows drawn by the user, on every board. Each has the colour of the key held, if any: the app never picks one.
 * An arrow never moves once drawn, whatever is drawn after it: those of one piece share the start of their path, like branches.
 */
export default function DrawnArrows() {
  const { internalArrows, newArrowStartSquare, newArrowOverSquare, boardOrientation } = useChessboardContext();
  const over = newArrowOverSquare?.square;
  const drawing = newArrowStartSquare && over && over !== newArrowStartSquare ? `${newArrowStartSquare}${over}` : null;
  const drawingColor = newArrowOverSquare?.color ?? PLAIN;

  const shapes = useMemo(() => {
    const arrows: Drawn[] = internalArrows.map((arrow) => ({ uci: arrow.startSquare + arrow.endSquare, color: arrow.color })).filter(({ uci }) => uci !== drawing);
    if (drawing) arrows.push({ uci: drawing, color: drawingColor });
    return arrows.map(({ uci, color }) => ({
      uci,
      color,
      points: arrowShape(arrowLine(squareCenter(uci.slice(0, 2), boardOrientation), squareCenter(uci.slice(2, 4), boardOrientation), 0), WIDTH),
    }));
  }, [internalArrows, drawing, drawingColor, boardOrientation]);

  if (shapes.length === 0) return null;
  return (
    <svg className="best-moves-arrows drawn-arrows" viewBox="0 0 8 8" aria-hidden="true">
      {byColor(shapes).map(([color, arrows]) => (
        <g key={color} className="arrow-tint" style={{ fill: color, stroke: color }}>
          {arrows.map(({ uci, points }) => <polygon key={uci} className="arrow-body" data-arrow={uci} points={points} />)}
        </g>
      ))}
    </svg>
  );
}
