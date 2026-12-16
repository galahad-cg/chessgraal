import type { ComponentProps, Ref } from "react";
import { Undo2 } from "lucide-react";
import MoveStrip, { MoveStripBar } from "../MoveStrip";
import LineNavBar from "./LineNavBar";
import ClassificationIcon from "./ClassificationIcon";
import type { useBoardExploration } from "../../hooks/useBoardExploration";
import type { useCandidateLines } from "../../hooks/useCandidateLines";
import { useFirstStepCue } from "../../hooks/useFirstStepCue";
import StepButton from "../StepButton";
import { tr } from "../../i18n";
import { classificationLabel, displayClassification, frenchSan } from "../../lib/reviewFormat";
import type { ReviewMove } from "../../lib/types";

type StripItems = ComponentProps<typeof MoveStripBar>["items"];

/**
 * Navigation bar of the Review: move strip of the variation or exploration (mobile), ‹ › controls of a variation,
 * or ‹ move › with the game's move strip.
 */
export default function ReviewNavControls({
  moves,
  index,
  firstPly,
  currentMove,
  hiddenFrom,
  candidates,
  exploration,
  explorationPly,
  explorationReplayLength,
  lineLength,
  lineStrip,
  explorationStrip,
  inVariation,
  backBlocked,
  canContinue,
  controlsRef,
  step,
  shownClass,
  setMoveStrip,
  onStripScroll,
  onSelectPly,
  onNote,
  onLeave,
}: {
  moves: ReviewMove[];
  index: number;
  firstPly: number;
  currentMove: ReviewMove | null;
  /** “Masquer les coups”: first half-move without a verdict, the strip stopping at the current move; null when nothing is hidden. */
  hiddenFrom: number | null;
  candidates: ReturnType<typeof useCandidateLines>;
  exploration: ReturnType<typeof useBoardExploration>;
  /** Displayed half-move of the explored move's continuation, null outside that continuation. */
  explorationPly: number | null;
  /** Length of the explored move's continuation (0 if it is not computed). */
  explorationReplayLength: number;
  /** Length of the open Stockfish variation, null without an open variation. */
  lineLength: number | null;
  lineStrip: StripItems | null;
  explorationStrip: StripItems | null;
  inVariation: boolean;
  backBlocked: boolean;
  /** At the end of a line, › carries on with the engine's best move. */
  canContinue: boolean;
  controlsRef: Ref<HTMLDivElement>;
  /** Step in the game, the variation or the exploration; `held`: button kept pressed. */
  step: (step: number, held?: boolean) => void;
  shownClass: (move: ReviewMove) => ReturnType<typeof displayClassification>;
  setMoveStrip: Ref<HTMLOListElement>;
  onStripScroll: () => void;
  onSelectPly: (ply: number) => void;
  /** Mobile: opens the move's note (the desktop note area has no room in the phone's tight layout). */
  /** Mobile: long press on a strip move → note of that move. */
  onNote?: { open: (ply: number) => void; has: (ply: number) => boolean };
  /** “Back to game”: leaves the variation and the exploration. */
  onLeave: () => void;
}) {
  const cueNext = useFirstStepCue(lineLength !== null, candidates.ply <= 0);
  const lineBack = (
    <button type="button" className="strip-return" title={tr("rv.withBackspace", { label: tr("rv.leaveLine") })} aria-label={tr("rv.leaveLine")} aria-keyshortcuts="Backspace" onClick={onLeave}><Undo2 size={20} aria-hidden="true" /></button>
  );
  const previous = { disabled: backBlocked, onStep: () => step(-1), repeat: () => step(-1, true) };
  if (lineStrip && lineLength !== null) {
    return (
      <MoveStripBar
        label={tr("rv.variationMoves", { n: (candidates.selected ?? 0) + 1 })}
        items={lineStrip}
        previous={previous}
        next={{ disabled: candidates.ply >= lineLength && !canContinue, onStep: () => step(1), repeat: () => step(1, true), cue: cueNext }}
      />
    );
  }
  if (explorationStrip) {
    return (
      <MoveStripBar
        label={tr("position.explorationMoves")}
        items={explorationStrip}
        leading={lineBack}
        previous={previous}
        next={{ disabled: !(explorationPly !== null ? explorationPly < explorationReplayLength : exploration.canRedo) && !canContinue, onStep: () => step(1), repeat: () => step(1, true) }}
      />
    );
  }
  if (inVariation) {
    return (
      <div className="review-live-controls in-variation" ref={controlsRef}>
        <LineNavBar
          onPrevious={() => step(-1)}
          repeatPrevious={() => step(-1, true)}
          onNext={() => step(1)}
          repeatNext={() => step(1, true)}
          canPrevious={!backBlocked}
          canNext={canContinue || (explorationPly !== null ? explorationPly < explorationReplayLength : lineLength !== null ? candidates.ply < lineLength : exploration.canRedo)}
          cueNext={cueNext}
          returnLabel={tr("rv.backToGame")}
          onReturn={onLeave}
          counter={lineLength !== null ? `${candidates.ply}/${lineLength}` : undefined}
        />
      </div>
    );
  }
  return (
    <div className="review-live-controls" ref={controlsRef}>
      <StepButton direction="previous" {...previous} disabled={index <= firstPly} />
      <span className="review-move-label">{currentMove ? `${currentMove.moveNumber}${currentMove.color === "w" ? "." : "..."} ${frenchSan(currentMove.san)}` : tr("rv.startPosition")}</span>
      {/* Mobile: scrolling move strip (the label above is only for desktop). In guessing mode: nothing of what follows, and no verdict since the moves were hidden. */}
      <MoveStrip
        label={tr("rv.gameMoves")}
        listRef={setMoveStrip}
        onScroll={onStripScroll}
        items={moves.slice(0, hiddenFrom === null ? moves.length : index).map((move) => {
          const selected = index === move.ply;
          const unjudged = hiddenFrom !== null && move.ply >= hiddenFrom;
          return {
            ply: move.ply,
            number: move.color === "w" || move.ply === 1 ? `${move.moveNumber}.${move.color === "b" ? ".." : ""}` : undefined,
            label: frenchSan(move.san),
            selected,
            badge: !unjudged &&<span className={`classification-dot badge ${shownClass(move)}`} title={classificationLabel(shownClass(move))} aria-hidden="true"><ClassificationIcon classification={shownClass(move)} /></span>,
            onSelect: () => onSelectPly(move.ply),
            onLongPress: onNote ? () => { onSelectPly(move.ply); onNote.open(move.ply); } : undefined,
            noted: onNote?.has(move.ply),
          };
        })}
      />
      <StepButton direction="next" spotlight disabled={explorationPly !== null ? explorationPly >= explorationReplayLength : index >= moves.length} onStep={() => step(1)} repeat={() => step(1, true)} />
    </div>
  );
}
