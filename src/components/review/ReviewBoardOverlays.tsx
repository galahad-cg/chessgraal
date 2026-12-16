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
import { namedReplyUci, type usePositionCoach } from "../PositionCoach";

/** Gap given to two arrows that follow each other in opposite directions (they would overlap). */
const ARROW_CLASH_OFFSET = 0.2;
const reverseUci = (uci: string) => `${uci.slice(2, 4)}${uci.slice(0, 2)}`;
const clashOffset = (uci: string, others: string[]) => (others.includes(reverseUci(uci)) ? ARROW_CLASH_OFFSET : 0);

/** Everything placed on the Review's board: arrows (best moves, threats, reply), verdict badges, promotion. */
export default function ReviewBoardOverlays({
  showArrows,
  showBestArrows = true,
  orientation,
  pieces,
  boardFen,
  currentMove,
  currentClass,
  playerColor,
  guessMasked,
  forkArrows,
  candidates,
  exploration,
  explorationBestUci,
  lineFen,
  previewPly,
  previewMove,
  previewArrow,
  coachInfo,
  lineCount,
  resignedKing = null,
  endArrows,
}: {
  showArrows: boolean;
  /** Best-move arrows; the red arrows (refutation, threats, reply) do not depend on this setting. */
  showBestArrows?: boolean;
  orientation: "white" | "black";
  pieces: ComponentProps<typeof PromotionPicker>["pieces"];
  /** Position displayed on the board. */
  boardFen: string;
  currentMove: ReviewMove | null;
  currentClass: ReturnType<typeof displayClassification> | null;
  playerColor: "w" | "b";
  guessMasked: boolean;
  forkArrows: TacticIllustration | null;
  candidates: ReturnType<typeof useCandidateLines>;
  exploration: ReturnType<typeof useBoardExploration>;
  explorationBestUci: string | null;
  lineFen: string | null;
  previewPly: number | null;
  /** Explored move's continuation: verdict of the move shown, and the move that follows. */
  previewMove: ReturnType<typeof useCandidateLines>["lineMove"];
  previewArrow: ReturnType<typeof nextLineArrow>;
  coachInfo: ReturnType<typeof usePositionCoach>;
  lineCount: number;
  /** Resigned game, king laid down: square of the king that receives the white flag in place of the mate's “#”. */
  resignedKing?: string | null;
  /** End of a line: the engine's ways to carry on, best first. */
  endArrows: { moves: string[]; side: "w" | "b" };
}) {
  const explorationFen = exploration.fen;
  const lastExplorationMove = exploration.lastMove;
  const showMoveVerdicts = !guessMasked && !explorationFen && !lineFen;
  const matedKing = useMemo(() => (guessMasked ? null : matedKingSquare(boardFen)), [guessMasked, boardFen]);
  // Best-move arrows: always shown, even when the move played is part of the top 3; the move played also has its arrow.
  // The arrows follow the list's lines exactly (same order, same rank); before they are computed, only the analysis's best move.
  const topMoves = candidates.lines.slice(0, Math.min(lineCount, candidates.extraFrom)).map((line) => line.pv[0]);
  const faulty = currentClass === "blunder" || currentClass === "mistake" || currentClass === "inaccuracy";
  // Opponent's mistake: the red arrow shows what their move threatens (not your reply, which the comment gives) next to their best move.
  const opponentFault = faulty && !!currentMove && currentMove.color !== playerColor;
  const playedThreats = useMemo(() => (opponentFault && currentMove ? playedThreatArrows(currentMove.fenBefore, currentMove.uci) : []), [opponentFault, currentMove]);
  // A line worse than the move played has no arrow (its card stays, greyed out), except while its card is hovered.
  const weakLines = weakCandidateLines(candidates.lines, currentMove?.uci);
  const bestArrows = topMoves
    .map((uci, rank) => ({ uci, rank }))
    .filter((arrow, i, all) => arrow.uci && (!weakLines[arrow.rank] || candidates.hovered === arrow.rank) && all.findIndex((other) => other.uci === arrow.uci) === i);
  // A red arrow (threat, reply) and a best-move arrow that follow each other in opposite directions would overlap: they are shifted.
  // A try with your own pieces shows one red arrow, the reply Galahad names, next to the board's green one (the better move).
  const ownTry = lastExplorationMove?.fenBefore.split(" ")[1] === playerColor;
  const replyUci = ownTry ? namedReplyUci(coachInfo) : coachInfo?.opponentMoves ? null : coachInfo?.replyUci ?? null;
  const redUcis = [currentMove?.refutationUci, ...playedThreats.slice(0, 2), replyUci].filter((uci): uci is string => Boolean(uci));
  const bestUcis = bestArrows.map((arrow) => arrow.uci);
  const bestArrowsShifted = bestArrows.map((arrow) => ({ ...arrow, offset: clashOffset(arrow.uci, redUcis) }));
  const redArrow = (uci: string) => ({ uci, rank: 0, offset: clashOffset(uci, explorationBestUci ? [...bestUcis, explorationBestUci] : bestUcis) });
  // Open variation: its first move is that of the side to move where the variations start.
  const rootSide = candidates.fen.split(" ")[1] === "b" ? "b" : "w";
  const lineArrow = lineFen ? nextLineArrow(candidates.selectedLine?.pv, candidates.ply, rootSide) : null;
  // Free exploration: arrows of the explored position's variations (not those of the position just left), without doubling the red reply.
  // After a try with your own pieces, they are the opponent's moves: only drawn when a variation card is hovered.
  const showExploredArrows = !guessMasked && Boolean(explorationFen) && candidates.fen === explorationFen && !lineFen && previewPly === null && !forkArrows;
  const exploredArrows = (ownTry ? [] : topMoves)
    .map((uci, rank) => ({ uci, rank }))
    .filter((arrow, i, all) => arrow.uci && arrow.uci !== replyUci && all.findIndex((other) => other.uci === arrow.uci) === i)
    .map((arrow) => ({ ...arrow, offset: clashOffset(arrow.uci, replyUci ? [replyUci] : []) }));

  // Hovering a variation card always shows its first move, even with the arrows turned off (or on a line the arrows leave out).
  const hoveredUci = candidates.hovered !== null ? candidates.lines[candidates.hovered]?.pv[0] : undefined;
  const listArrows = [
    ...(showArrows && showBestArrows && showMoveVerdicts && !forkArrows ? bestArrowsShifted : []),
    ...(showArrows && showExploredArrows ? exploredArrows : []),
  ];
  const hoverArrow = hoveredUci && candidates.hovered !== null && !lineFen && previewPly === null && !forkArrows && !guessMasked
    && (explorationFen ? showExploredArrows : true) && !listArrows.some((arrow) => arrow.uci === hoveredUci)
    ? { uci: hoveredUci, rank: candidates.hovered } : null;

  return (
    <>
      {hoverArrow && <BestMovesArrows orientation={orientation} highlightedRank={hoverArrow.rank} color={ARROW_COLORS[rootSide]} arrows={[hoverArrow]} />}
      {showArrows && showMoveVerdicts && currentMove?.refutationUci && !explorationBestUci && !forkArrows && !opponentFault && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color="#e5484d" arrows={[redArrow(currentMove.refutationUci)]} />
      )}
      {showArrows && showMoveVerdicts && playedThreats.length > 0 && !forkArrows && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color="#e5484d" arrows={playedThreats.slice(0, 2).map(redArrow)} />
      )}
      {/* Move played by hand: the reply that Galahad announces (“l'adversaire peut répondre…”) is drawn in red. */}
      {showArrows && explorationFen && !lineFen && previewPly === null && !guessMasked && !forkArrows && replyUci && (
        <BestMovesArrows orientation={orientation} highlightedRank={null} color="#e5484d" arrows={[redArrow(replyUci)]} />
      )}
      {forkArrows && <BestMovesArrows orientation={orientation} highlightedRank={null} color="#e5484d" arrows={forkArrows.arrows.map((uci) => ({ uci, rank: 0 }))} />}
      {showArrows && showBestArrows && showMoveVerdicts && bestArrows.length > 0 && !forkArrows && (
        <BestMovesArrows orientation={orientation} highlightedRank={candidates.hovered} arrows={bestArrowsShifted} color={currentMove ? ARROW_COLORS[currentMove.color] : undefined} />
      )}
      {showArrows && showExploredArrows && exploredArrows.length > 0 && (
        <BestMovesArrows orientation={orientation} highlightedRank={candidates.hovered} arrows={exploredArrows} color={ARROW_COLORS[rootSide]} />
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
      {!matedKing && !guessMasked && lineFen && candidates.lineMove && (candidates.lineMove.classification || candidates.lineMove.calculating) && (
        <VerdictBadge square={candidates.lineMove.square} orientation={orientation} classification={candidates.lineMove.classification} calculating={candidates.lineMove.calculating} />
      )}
      {!matedKing && !guessMasked && !forkArrows && previewMove && (previewMove.classification || previewMove.calculating) && (
        <VerdictBadge square={previewMove.square} orientation={orientation} classification={previewMove.classification} calculating={previewMove.calculating} />
      )}
      {/* On a mate, only the mating move's badge gives way to the “#”; the other explored moves keep theirs. */}
      {!guessMasked && explorationFen && !lineFen && previewPly === null && exploration.badges.filter((badge) => !matedKing || badge.square !== lastExplorationMove?.to).map((badge) => (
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
