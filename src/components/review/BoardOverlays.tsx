import { squareToCell } from "../../lib/boardGeometry";
import { classificationLabel, frenchSan } from "../../lib/reviewFormat";
import ClassificationIcon from "./ClassificationIcon";
import { tr } from "../../i18n";
import { L } from "../../lib/hints/core";

/** Centre of the square in board units (1 = one square), for SVG layers in viewBox 0 0 8 8. */
function squareCenter(square: string, orientation: "white" | "black") {
  const { column, row } = squareToCell(square, orientation);
  return { x: column + 0.5, y: row + 0.5 };
}

// Best-move arrows: the thickness decreases with rank (1st = best move).
const BEST_ARROW_WIDTHS = [0.2, 0.15, 0.11, 0.08, 0.055];
/** Share of the arrow's colour (the rest is white) according to rank. */
const BEST_ARROW_STRENGTH = [100, 75, 55, 40, 28];
/** Gap between two side-by-side arrows, in squares (a little more than the sum of their half-thicknesses). */
const ARROW_SPREAD = 0.22;
/**
 * Arrows starting from the same square in the same direction (e7→e6 and e7→e5): they would overlap, so they are moved apart on either
 * side of the axis, the best on the reference side. Knight moves (bent path) are not grouped.
 */
export function spreadOffsets(arrows: { uci: string; rank: number }[]): Map<string, number> {
  const groups = new Map<string, { uci: string; rank: number }[]>();
  for (const arrow of arrows) {
    const dx = arrow.uci.charCodeAt(2) - arrow.uci.charCodeAt(0);
    const dy = arrow.uci.charCodeAt(3) - arrow.uci.charCodeAt(1);
    if ((Math.abs(dx) === 1 && Math.abs(dy) === 2) || (Math.abs(dx) === 2 && Math.abs(dy) === 1)) continue;
    const key = `${arrow.uci.slice(0, 2)}:${Math.sign(dx)},${Math.sign(dy)}`;
    groups.set(key, [...(groups.get(key) ?? []), arrow]);
  }
  const offsets = new Map<string, number>();
  for (const [key, group] of groups) {
    const [origin, signs] = key.split(":");
    const [dx, dy] = signs.split(",").map(Number);
    // Opposite arrows from the same square (c5→c3 and c5→c8) would read as one double-headed line: each direction keeps to its own right,
    // i.e. to opposite sides of the axis, the best nearest to it.
    const opposed = groups.has(`${origin}:${-dx},${-dy}`);
    if (!opposed && group.length < 2) continue;
    group.sort((a, b) => a.rank - b.rank).forEach((arrow, index) => offsets.set(arrow.uci, opposed ? ARROW_SPREAD / 3 + index * ARROW_SPREAD : (index - (group.length - 1) / 2) * ARROW_SPREAD));
  }
  return offsets;
}

type Point = { x: number; y: number };
const isKnightMove = (uci: string) => {
  const dx = Math.abs(uci.charCodeAt(2) - uci.charCodeAt(0));
  const dy = Math.abs(uci.charCodeAt(3) - uci.charCodeAt(1));
  return (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
};
/** Straight legs of a move's arrow, in file/rank units: one for a straight move, two for a knight (long side first, or short side first when `short`). */
function arrowLegs(uci: string, short = false): [Point, Point][] {
  const from = { x: uci.charCodeAt(0), y: uci.charCodeAt(1) };
  const to = { x: uci.charCodeAt(2), y: uci.charCodeAt(3) };
  if (!isKnightMove(uci)) return [[from, to]];
  const horizontalFirst = (Math.abs(to.x - from.x) > Math.abs(to.y - from.y)) !== short;
  const corner = horizontalFirst ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
  return [[from, corner], [corner, to]];
}
/** Two legs on the same line that share more than half a square: drawn one over the other, they would read as one arrow. */
function legsOverlap([a0, a1]: [Point, Point], [b0, b1]: [Point, Point]) {
  const ux = a1.x - a0.x, uy = a1.y - a0.y, vx = b1.x - b0.x, vy = b1.y - b0.y;
  if (Math.abs(ux * vy - uy * vx) > 1e-9 || Math.abs((b0.x - a0.x) * uy - (b0.y - a0.y) * ux) > 1e-9) return false;
  const norm = Math.hypot(ux, uy);
  const along = (p: Point) => ((p.x - a0.x) * ux + (p.y - a0.y) * uy) / norm;
  return Math.min(norm, Math.max(along(b0), along(b1))) - Math.max(0, Math.min(along(b0), along(b1))) > 0.5;
}
const arrowsOverlap = (a: string, b: string, shortA = false) => arrowLegs(a, shortA).some((legA) => arrowLegs(b).some((legB) => legsOverlap(legA, legB)));
/**
 * Arrows of different pieces running along the same line (a queen along the 3rd rank and the last leg of a knight's L):
 * a knight whose L overlaps another arrow takes its other route (short side first) when that one is free; two straight arrows
 * are moved apart on either side of the line. Same-origin arrows are left to `spreadOffsets` (`taken`).
 */
export function avoidOverlaps(ucis: string[], taken: Map<string, number> = new Map()): { bend: Set<string>; offsets: Map<string, number> } {
  const bend = new Set<string>();
  const offsets = new Map<string, number>();
  ucis.forEach((uci, i) => {
    const others = ucis.filter((_, j) => j !== i);
    if (isKnightMove(uci) && others.some((other) => arrowsOverlap(uci, other)) && !others.some((other) => arrowsOverlap(uci, other, true))) bend.add(uci);
  });
  ucis.forEach((a, i) => ucis.slice(i + 1).forEach((b) => {
    if (a === b || isKnightMove(a) || isKnightMove(b) || taken.has(a) || taken.has(b) || offsets.has(a) || offsets.has(b) || a.slice(0, 2) === b.slice(0, 2) || !arrowsOverlap(a, b)) return;
    const [[a0, a1]] = arrowLegs(a);
    const [[b0, b1]] = arrowLegs(b);
    const same = (a1.x - a0.x) * (b1.x - b0.x) + (a1.y - a0.y) * (b1.y - b0.y) > 0;
    // Same direction: opposite sides of the axis; opposite directions: each to its own right, which is already opposite sides.
    offsets.set(a, same ? -ARROW_SPREAD / 2 : ARROW_SPREAD / 2);
    offsets.set(b, ARROW_SPREAD / 2);
  }));
  return { bend, offsets };
}

const LABEL_RADIUS = 0.23;

/** The line of an arrow from square centre to square centre, shifted sideways by `offset`: its bend if a knight's, and the direction of its head. */
function arrowLine(rawFrom: { x: number; y: number }, rawTo: { x: number; y: number }, offset: number, bend?: boolean) {
  // Two opposite arrows (c5→d4 and d4→c5) overlap: each is shifted to its right so that both can be seen.
  const norm = Math.hypot(rawTo.x - rawFrom.x, rawTo.y - rawFrom.y) || 1;
  const shiftX = -((rawTo.y - rawFrom.y) / norm) * offset;
  const shiftY = ((rawTo.x - rawFrom.x) / norm) * offset;
  const from = { x: rawFrom.x + shiftX, y: rawFrom.y + shiftY };
  const to = { x: rawTo.x + shiftX, y: rawTo.y + shiftY };
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  // Knight: bent path (long side of the L first), the head follows the last segment.
  const knight = (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
  const corner = knight ? ((dx > dy) !== Boolean(bend) ? { x: to.x, y: from.y } : { x: from.x, y: to.y }) : null;
  const last = corner ?? from;
  const length = Math.hypot(to.x - last.x, to.y - last.y);
  return { from, to, corner, length, ux: (to.x - last.x) / length, uy: (to.y - last.y) / length };
}

/** Where the letter goes: just behind the head, which stays whole, so that the arrow reads as an arrow. */
function labelPoint({ to, ux, uy, length }: ReturnType<typeof arrowLine>, width: number, shift: number) {
  const back = Math.min(2.2 * width + LABEL_RADIUS + 0.02 + shift, length);
  return { x: to.x - ux * back, y: to.y - uy * back };
}

/** Space kept between two letters, in squares. */
const LABEL_GAP = 0.06;

/** For each labelled arrow, the few squares its letter steps back so as not to cover an earlier one. */
export function labelShifts(arrows: { uci: string; offset?: number; bend?: boolean }[], rank: number): number[] {
  const placed: { x: number; y: number }[] = [];
  return arrows.map(({ uci, offset = 0, bend }) => {
    const line = arrowLine(squareCenter(uci.slice(0, 2), "white"), squareCenter(uci.slice(2, 4), "white"), offset, bend);
    const covers = (shift: number) => {
      const point = labelPoint(line, BEST_ARROW_WIDTHS[rank], shift);
      return placed.some((other) => Math.hypot(other.x - point.x, other.y - point.y) < 2 * LABEL_RADIUS + LABEL_GAP);
    };
    let shift = 0;
    while (shift < 0.6 && covers(shift)) shift += 0.05;
    placed.push(labelPoint(line, BEST_ARROW_WIDTHS[rank], shift));
    return shift;
  });
}

export function BestMovesArrows({ arrows, orientation, highlightedRank, color = "var(--arrow-w, #f59e0b)", opacity = 1, layer }: { /** Draws only the arrows or only their letters, for letters above every arrow. */ layer?: "shapes" | "labels"; arrows: { uci: string; rank: number; offset?: number; bend?: boolean; /** Letter of the answer the arrow stands for, written on it: the colour is not its only link to the button. */ label?: string; /** Squares added between the letter and the head, to keep two letters apart. */ labelShift?: number; /** Full colour whatever the rank: the colour identifies the arrow. */ pure?: boolean }[]; orientation: "white" | "black"; highlightedRank: number | null; color?: string; opacity?: number }) {
  const center = (square: string) => squareCenter(square, orientation);
  const spread = spreadOffsets(arrows);
  const avoid = avoidOverlaps(arrows.map((arrow) => arrow.uci), spread);
  return (
    <svg className="best-moves-arrows" viewBox="0 0 8 8" aria-hidden="true" style={opacity < 1 ? { opacity } : undefined}>
      {/* The longest arrows first, the short ones on top: two aligned moves (Bd6 and Bc5) both stay visible. */}
      {arrows.map((arrow) => {
        const a = center(arrow.uci.slice(0, 2));
        const b = center(arrow.uci.slice(2, 4));
        return { ...arrow, offset: (arrow.offset ?? 0) + (spread.get(arrow.uci) ?? 0) + (avoid.offsets.get(arrow.uci) ?? 0), bend: arrow.bend || avoid.bend.has(arrow.uci), length: Math.hypot(b.x - a.x, b.y - a.y) };
      }).sort((a, b) => b.length - a.length || b.rank - a.rank).map(({ uci, rank, offset = 0, bend, label, labelShift = 0, pure }) => {
        const line = arrowLine(center(uci.slice(0, 2)), center(uci.slice(2, 4)), offset, bend);
        const { from, to, corner, ux, uy } = line;
        const width = BEST_ARROW_WIDTHS[rank] ?? BEST_ARROW_WIDTHS[BEST_ARROW_WIDTHS.length - 1];
        // The lower the variation, the lighter the arrow: superimposed arrows can be told apart.
        const tint = rank === 0 || pure ? color : `color-mix(in srgb, ${color} ${BEST_ARROW_STRENGTH[rank] ?? BEST_ARROW_STRENGTH[BEST_ARROW_STRENGTH.length - 1]}%, #fff)`;
        // The arrow goes from the centre of the starting square to the centre of the arrival square, like the arrows drawn with a right click
        // (at least one square long: the head always fits).
        const headLength = 2.2 * width;
        const headHalf = 1.7 * width;
        const baseX = to.x - ux * headLength;
        const baseY = to.y - uy * headLength;
        const shaft = `${from.x},${from.y} ${corner ? `${corner.x},${corner.y} ` : ""}${baseX},${baseY}`;
        const letter = labelPoint(line, width, labelShift);
        const head = `${to.x},${to.y} ${baseX - uy * headHalf},${baseY + ux * headHalf} ${baseX + uy * headHalf},${baseY - ux * headHalf}`;
        return (
          <g key={uci} opacity={highlightedRank === null || highlightedRank === rank ? 1 : 0.18}>
            <g className="best-arrow-shape">
              {layer !== "labels" && <polyline fill="none" style={{ stroke: tint }} strokeWidth={width} points={shaft} />}
              {layer !== "labels" && <polygon style={{ fill: tint }} points={head} />}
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
