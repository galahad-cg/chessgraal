import { useMemo } from "react";
import type { ComponentProps } from "react";
import PromotionPicker from "../board/PromotionPicker";
import { BestMovesArrows, VerdictBadge } from "./BoardOverlays";
import type { useBoardExploration } from "../../hooks/useBoardExploration";
import type { useCandidateLines } from "../../hooks/useCandidateLines";
import { weakCandidateLines } from "../../lib/candidateWeakness";
import { matedKingSquare } from "../../lib/exerciseSequence";
import { playedThreatArrows } from "../../lib/hints";
import { ARROW_COLORS } from "../../lib/lastMove";
import { nextLineArrow } from "../../lib/lineArrow";
import type { displayClassification } from "../../lib/reviewFormat";
import type { TacticIllustration } from "../../lib/tacticIllustration";
import type { ReviewMove } from "../../lib/types";
import type { useTryLines } from "./useTryLines";

/** Gap given to two arrows that follow each other in opposite directions (they would overlap). */
const ARROW_CLASH_OFFSET = 0.2;
const reverseUci = (uci: string) => `${uci.slice(2, 4)}${uci.slice(0, 2)}`;
const clashOffset = (uci: string, others: string[]) => (others.includes(reverseUci(uci)) ? ARROW_CLASH_OFFSET : 0);

/** Everything placed on the Review's board: arrows (best moves, threats, reply), verdict badges, promotion. */
export default function ReviewBoardOverlays({
  showArrows,
  showThreats,
  showBestArrows = true,
  orientation,
  pieces,
  boardFen,
  currentMove,
  currentClass,
  playerColor,
  guessMasked,
  blind,
  forkArrows,
  candidates,
  exploration,
  tried,
  lineFen,
  previewPly,
  previewMove,
  previewArrow,
  lineCount,
  resignedKing = null,
  endArrows,
}: {
  /** “Best-move arrows” setting. */
  showArrows: boolean;
  /** “Opponent's threat arrow” setting: the red arrows (refutation, threats), whatever the other one says. */
  showThreats: boolean;
  /** Best-move arrows held back for now (quiet opponent); the red arrows do not depend on it. */
  showBestArrows?: boolean;
  orientation: "white" | "black";
  pieces: ComponentProps<typeof PromotionPicker>["pieces"];
  /** Position displayed on the board. */
  boardFen: string;
  currentMove: ReviewMove | null;
  currentClass: ReturnType<typeof displayClassification> | null;
  playerColor: "w" | "b";
  guessMasked: boolean;
  /** “Masquer les coups”: no verdict badge and no arrow about the move played; a variation opened from its card keeps its own. */
  blind: boolean;
  forkArrows: TacticIllustration | null;
  candidates: ReturnType<typeof useCandidateLines>;
  exploration: ReturnType<typeof useBoardExploration>;
  /** The last move tried on the board, once judged, and the best moves of the position it was played from. */
  tried: ReturnType<typeof useTryLines>;
  lineFen: string | null;
  previewPly: number | null;
  /** Explored move's continuation: verdict of the move shown, and the move that follows. */
  previewMove: ReturnType<typeof useCandidateLines>["lineMove"];
  previewArrow: ReturnType<typeof nextLineArrow>;
  lineCount: number;
  /** Resigned game, king laid down: square of the king that receives the white flag in place of the mate's “#”. */
  resignedKing?: string | null;
  /** End of a line: the engine's ways to carry on, best first. */
  endArrows: { moves: string[]; side: "w" | "b" };
}) {
  const explorationFen = exploration.fen;
  const lastExplorationMove = exploration.lastMove;
  const showMoveVerdicts = !blind && !explorationFen && !lineFen;
  const matedKing = useMemo(() => (guessMasked ? null : matedKingSquare(boardFen)), [guessMasked, boardFen]);
  // The move the arrows are about: the last try, or else the game's. Both get the same arrows.
  const judged = !explorationFen
    ? { uci: currentMove?.uci, color: currentMove?.color, fenBefore: currentMove?.fenBefore, cls: currentClass, reply: currentMove?.refutationUci, lines: candidates }
    : tried.move && previewPly === null
      ? {
          uci: tried.move.uci,
          color: tried.move.color,
          fenBefore: tried.move.fenBefore,
          cls: tried.move.classification ?? null,
          reply: tried.move.classification === "mistake" || tried.move.classification === "blunder" ? tried.move.evalAfter?.pv[0] : undefined,
          lines: tried.lines,
        }
      : null;
  const showJudged = judged !== null && !blind && !lineFen && !forkArrows;
  // The variation cards are those of the judged move, except after a try (they then list what can be played next).
  const cardsMatch = judged?.lines === candidates;
  // Best-move arrows: always shown, even when the move played is part of the top 3; the move played also has its arrow.
  // The arrows follow the list's lines exactly (same order, same rank); before they are computed, only the analysis's best move.
  const topMoves = judged ? judged.lines.lines.slice(0, Math.min(lineCount, judged.lines.extraFrom)).map((line) => line.pv[0]) : [];
  const faulty = judged?.cls === "blunder" || judged?.cls === "mistake" || judged?.cls === "inaccuracy";
  // Opponent's mistake: the red arrow shows what their move threatens (not your reply, which the comment gives) next to their best move.
  const opponentFault = faulty && judged?.color !== undefined && judged.color !== playerColor;
  const faultFen = opponentFault ? judged?.fenBefore : undefined;
  const faultUci = opponentFault ? judged?.uci : undefined;
  const playedThreats = useMemo(() => (faultFen && faultUci ? playedThreatArrows(faultFen, faultUci).slice(0, 2) : []), [faultFen, faultUci]);
  const refutationUci = opponentFault ? undefined : judged?.reply;
  // A line worse than the move played has no arrow (its card stays, greyed out), except while its card is hovered.
  const weakLines = weakCandidateLines(judged?.lines.lines ?? [], judged?.uci);
  const bestArrows = topMoves
    .map((uci, rank) => ({ uci, rank }))
    .filter((arrow, i, all) => arrow.uci && (!weakLines[arrow.rank] || (cardsMatch && candidates.hovered === arrow.rank)) && all.findIndex((other) => other.uci === arrow.uci) === i);
  // A red arrow (threat, reply) and a best-move arrow that follow each other in opposite directions would overlap: they are shifted.
  // Only the arrows really drawn count: a setting turned off leaves the other's arrows in the middle of their squares.
  const redUcis = (showThreats ? [refutationUci, ...playedThreats] : []).filter((uci): uci is string => Boolean(uci));
  const bestUcis = bestArrows.map((arrow) => arrow.uci);
  const bestArrowsShifted = bestArrows.map((arrow) => ({ ...arrow, offset: clashOffset(arrow.uci, redUcis) }));
  const redArrow = (uci: string) => ({ uci, rank: 0, offset: clashOffset(uci, showArrows && showBestArrows ? bestUcis : []) });
  // Open variation: its first move is that of the side to move where the variations start.
  const rootSide = candidates.fen.split(" ")[1] === "b" ? "b" : "w";
  const lineArrow = lineFen ? nextLineArrow(candidates.selectedLine?.pv, candidates.ply, rootSide) : null;

  // Hovering a variation card always shows its first move, even with the arrows turned off (or on a line the arrows leave out).
  const hoveredUci = candidates.hovered !== null ? candidates.lines[candidates.hovered]?.pv[0] : undefined;
  const listed = showArrows && showBestArrows && showJudged ? bestUcis : [];
  const hoverArrow = hoveredUci && candidates.hovered !== null && !lineFen && previewPly === null && !forkArrows && !guessMasked
    && (!explorationFen || candidates.fen === explorationFen) && !listed.includes(hoveredUci)
    ? { uci: hoveredUci, rank: candidates.hovered } : null;

  return (
    <>
      {hoverArrow && <BestMovesArrows orientation={orientation} highlightedRank={hoverArrow.rank} color={ARROW_COLORS[rootSide]} arrows={[hoverArrow]} />}
      {showThreats && showJudged && refutationUci && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color="#e5484d" arrows={[redArrow(refutationUci)]} />
      )}
      {showThreats && showJudged && playedThreats.length > 0 && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color="#e5484d" arrows={playedThreats.map(redArrow)} />
      )}
      {forkArrows && <BestMovesArrows orientation={orientation} highlightedRank={null} color="#e5484d" arrows={forkArrows.arrows.map((uci) => ({ uci, rank: 0 }))} />}
      {showArrows && showBestArrows && showJudged && bestArrows.length > 0 && (
        <BestMovesArrows orientation={orientation} highlightedRank={cardsMatch ? candidates.hovered : null} arrows={bestArrowsShifted} color={judged?.color ? ARROW_COLORS[judged.color] : undefined} />
      )}
      {showArrows && lineArrow && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color={ARROW_COLORS[lineArrow.side]} arrows={[{ uci: lineArrow.uci, rank: 0 }]} />
      )}
      {showArrows && previewArrow && !guessMasked && !forkArrows && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color={ARROW_COLORS[previewArrow.side]} arrows={[{ uci: previewArrow.uci, rank: 0 }]} />
      )}
      {showArrows && endArrows.moves.length > 0 && !forkArrows && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color={ARROW_COLORS[endArrows.side]} arrows={endArrows.moves.map((uci, rank) => ({ uci, rank }))} />
      )}
      {matedKing && <VerdictBadge square={matedKing} orientation={orientation} classification="checkmate" />}
      {!matedKing && resignedKing && <VerdictBadge square={resignedKing} orientation={orientation} classification="resignation" />}
      {!matedKing && !resignedKing && !forkArrows && showMoveVerdicts && currentMove?.uci && currentClass && <VerdictBadge square={currentMove.uci.slice(2, 4)} orientation={orientation} classification={currentClass} san={currentMove.san} />}
      {!matedKing && !blind && lineFen && candidates.lineMove && (candidates.lineMove.classification || candidates.lineMove.calculating) && (
        <VerdictBadge square={candidates.lineMove.square} orientation={orientation} classification={candidates.lineMove.classification} calculating={candidates.lineMove.calculating} />
      )}
      {!matedKing && !blind && !forkArrows && previewMove && (previewMove.classification || previewMove.calculating) && (
        <VerdictBadge square={previewMove.square} orientation={orientation} classification={previewMove.classification} calculating={previewMove.calculating} />
      )}
      {/* On a mate, only the mating move's badge gives way to the “#”; the other explored moves keep theirs. */}
      {!blind && explorationFen && !lineFen && previewPly === null && exploration.badges.filter((badge) => !matedKing || badge.square !== lastExplorationMove?.to).map((badge) => (
        <VerdictBadge key={`badge-${badge.square}-${badge.san}`} square={badge.square} orientation={orientation} classification={badge.classification ?? null} san={badge.san} calculating={badge.isCalculating} />
      ))}
      {exploration.pendingPromotion && (
        <PromotionPicker
          square={exploration.pendingPromotion.to}
          color={exploration.pendingPromotion.color}
          orientation={orientation}
          pieces={pieces}
          onSelect={exploration.choosePromotion}
          onCancel={exploration.cancelPromotion}
        />
      )}
    </>
  );
}
