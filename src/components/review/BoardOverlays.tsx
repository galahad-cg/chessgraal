import { arrowLine, arrowShape, arrowStop, avoidOverlaps, BEST_ARROW_WIDTHS, LABEL_RADIUS, labelPoint, spreadOffsets, squareCenter } from "../../lib/arrowGeometry";
import { squareToCell } from "../../lib/boardGeometry";
import { classificationLabel, frenchSan } from "../../lib/reviewFormat";
import ClassificationIcon from "./ClassificationIcon";
import { tr } from "../../i18n";
import { L } from "../../lib/hints/core";

/** Share of the arrow's colour (the rest is white) according to rank. */
const BEST_ARROW_STRENGTH = [100, 75, 55, 40, 28];
export function BestMovesArrows({ arrows, orientation, highlightedRank, color = "var(--arrow-w, #f59e0b)", opacity = 1, layer }: { /** Draws only the arrows or only their letters, for letters above every arrow. */ layer?: "shapes" | "labels"; arrows: { uci: string; rank: number; offset?: number; bend?: boolean; /** Letter of the answer the arrow stands for, written on it: the colour is not its only link to the button. */ label?: string; /** Squares added between the letter and the head, to keep two letters apart. */ labelShift?: number; /** Full colour whatever the rank: the colour identifies the arrow. */ pure?: boolean }[]; orientation: "white" | "black"; highlightedRank: number | null; color?: string; opacity?: number }) {
  const center = (square: string) => squareCenter(square, orientation);
  const spread = spreadOffsets(arrows);
  const avoid = avoidOverlaps(arrows.map((arrow) => arrow.uci), spread);
  const ucis = arrows.map((arrow) => arrow.uci);
  return (
    <svg className="best-moves-arrows" viewBox="0 0 8 8" aria-hidden="true" style={opacity < 1 ? { opacity } : undefined}>
      {/* The longest arrows first, the short ones on top: two aligned moves (Bd6 and Bc5) both stay visible. */}
      {arrows.map((arrow) => {
        const a = center(arrow.uci.slice(0, 2));
        const b = center(arrow.uci.slice(2, 4));
        return { ...arrow, offset: (arrow.offset ?? 0) + (spread.get(arrow.uci) ?? 0) + (avoid.offsets.get(arrow.uci) ?? 0), bend: arrow.bend || avoid.bend.has(arrow.uci), length: Math.hypot(b.x - a.x, b.y - a.y) };
      }).sort((a, b) => b.length - a.length || b.rank - a.rank).map(({ uci, rank, offset = 0, bend, label, labelShift = 0, pure }) => {
        const line = arrowLine(center(uci.slice(0, 2)), center(uci.slice(2, 4)), offset, bend, arrowStop(uci, ucis));
        const width = BEST_ARROW_WIDTHS[rank] ?? BEST_ARROW_WIDTHS[BEST_ARROW_WIDTHS.length - 1];
        // The lower the variation, the lighter the arrow: superimposed arrows can be told apart.
        const tint = rank === 0 || pure ? color : `color-mix(in srgb, ${color} ${BEST_ARROW_STRENGTH[rank] ?? BEST_ARROW_STRENGTH[BEST_ARROW_STRENGTH.length - 1]}%, #fff)`;
        const letter = labelPoint(line, width, labelShift);
        return (
          <g key={uci} opacity={highlightedRank === null || highlightedRank === rank ? 1 : 0.18}>
            <g className="best-arrow-shape">
              {layer !== "labels" && <polygon className="arrow-body" style={{ fill: tint, stroke: tint }} points={arrowShape(line, width)} />}
              {label && layer !== "shapes" && (
                <g className="best-arrow-label">
                  <circle cx={letter.x} cy={letter.y} r={LABEL_RADIUS} style={{ fill: tint }} />
                  <text x={letter.x} y={letter.y} dy="0.115" textAnchor="middle" fontSize="0.33" fontWeight="800" fill={ARROW_EDGE_COLOR}>{label}</text>
                </g>
              )}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** Position (in % of the board) of the verdict badge, in the top right corner of the square. */
function verdictBadgePosition(square: string, orientation: "white" | "black") {
  const { column, row } = squareToCell(square, orientation);
  return { left: `${((column + 0.8) / 8) * 100}%`, top: `${((row + 0.2) / 8) * 100}%` };
}

/**
 * Verdict badge placed on a square (Review, Position, exercises): icon of the move's class,
 * “…” during the computation, or “#” on the mated king (`classification="checkmate"`).
 */
export function VerdictBadge({ square, orientation, classification, san, calculating = false }: { square: string; orientation: "white" | "black"; classification: string | null; san?: string; calculating?: boolean }) {
  const label = classification === "checkmate" ? tr("rv.checkmate") : classification === "resignation" ? tr("rv.resignation") : classification ? classificationLabel(classification) : null;
  const move = san && frenchSan(san);
  const title = calculating ? (move ? tr("rv.calculatingFor", { move }) : tr("rv.calculating")) : label && move ? `${label}${L(" : ", ": ")}${move}` : label ?? move;
  return (
    <span className={`review-square-verdict ${calculating ? "calculating" : classification ?? ""}`} style={verdictBadgePosition(square, orientation)} title={title}>
      {calculating ? "…" : <ClassificationIcon classification={classification ?? ""} />}
    </span>
  );
}

// Hairline per side, in board units (1 = one square): ≈ 0.75 px for a ~600 px board.
const ARROW_EDGE = 0.007;
/** Offset (in squares) of the knight lines' elbow towards the inside of the L. */
const KNIGHT_LINE_OFFSET = 0.14;
const ARROW_EDGE_COLOR = "#0d1117";

/** Discreet lines (no head, from the edge of the origin square) of the pieces that attack or defend a square; they stop before the square to leave the piece visible. */
export function ContestLines({ orientation, target, from, color, opacity = 0.7, dashed = false }: { orientation: "white" | "black"; target: string; from: string[]; color: string; opacity?: number; dashed?: boolean }) {
  const center = (square: string) => squareCenter(square, orientation);
  const to = center(target);
  return (
    <svg className="best-moves-arrows" viewBox="0 0 8 8" aria-hidden="true" style={{ opacity }}>
      {from.map((square) => {
        const origin = center(square);
        const dx = Math.abs(to.x - origin.x);
        const dy = Math.abs(to.y - origin.y);
        // Knight: bent path (long side of the L first), like the move arrows. The elbow is shifted towards
        // the inside of the L so as not to overlap the straight lines arriving on the same row or column.
        const knight = (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
        let points: string;
        if (knight) {
          const k = KNIGHT_LINE_OFFSET;
          const sx = Math.sign(to.x - origin.x);
          const sy = Math.sign(to.y - origin.y);
          if (dx < dy) {
            // Vertical first, then horizontal towards the target.
            const x = origin.x + sx * k;
            const y = to.y - sy * k;
            points = `${x},${origin.y + sy * 0.48} ${x},${y} ${to.x - sx * 0.5},${y}`;
          } else {
            // Horizontal first, then vertical towards the target.
            const y = origin.y + sy * k;
            const x = to.x - sx * k;
            points = `${origin.x + sx * 0.48},${y} ${x},${y} ${x},${to.y - sy * 0.5}`;
          }
        } else {
          const length = Math.hypot(dx, dy);
          const ux = (to.x - origin.x) / length;
          const uy = (to.y - origin.y) / length;
          points = `${origin.x + ux * 0.48},${origin.y + uy * 0.48} ${to.x - ux * 0.5},${to.y - uy * 0.5}`;
        }
        return (
          <g key={square} strokeDasharray={dashed ? "0.14 0.09" : undefined}>
            <polyline fill="none" points={points} stroke={ARROW_EDGE_COLOR} strokeWidth={0.06 + 2 * ARROW_EDGE} strokeLinecap="round" strokeLinejoin="round" />
            <polyline fill="none" points={points} stroke={color} strokeWidth="0.06" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      })}
    </svg>
  );
}
