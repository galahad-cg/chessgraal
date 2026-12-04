import type { ComponentProps, Ref } from "react";
import { ChevronLeft, ChevronRight, FileText, X } from "lucide-react";
import MoveStrip, { MoveStripBar } from "../MoveStrip";
import LineNavBar from "./LineNavBar";
import ClassificationIcon from "./ClassificationIcon";
import type { useBoardExploration } from "../../hooks/useBoardExploration";
import type { useCandidateLines } from "../../hooks/useCandidateLines";
import { useFirstStepCue } from "../../hooks/useFirstStepCue";
import { onPress } from "../../lib/press";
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
  guessMasked,
  guessMode,
  guessValidated,
  candidates,
  exploration,
  explorationPly,
  explorationReplayLength,
  lineLength,
  lineStrip,
  explorationStrip,
  inVariation,
  backBlocked,
  controlsRef,
  step,
  shownClass,
  setMoveStrip,
  onStripScroll,
  onSelectPly,
  onShowReport,
  onNote,
  coachCloses,
}: {
  moves: ReviewMove[];
  index: number;
  firstPly: number;
  currentMove: ReviewMove | null;
  guessMasked: boolean;
  guessMode: boolean;
  guessValidated: boolean;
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
  controlsRef: Ref<HTMLDivElement>;
  /** Step in the game, the variation or the exploration; `held`: button kept pressed. */
  step: (step: number, held?: boolean) => void;
  shownClass: (move: ReviewMove) => ReturnType<typeof displayClassification>;
  setMoveStrip: Ref<HTMLOListElement>;
  onStripScroll: () => void;
  onSelectPly: (ply: number) => void;
  onShowReport: () => void;
  /** Mobile: opens the move's note (the desktop note area has no room in the phone's tight layout). */
  /** Mobile: long press on a strip move → note of that move. */
  onNote?: { open: (ply: number) => void; has: (ply: number) => boolean };
  /** The variation was opened by Galahad: its cross (✕) closes it, the bar's « back » button would be redundant. */
  coachCloses?: boolean;
}) {
  const cueNext = useFirstStepCue(lineLength !== null, candidates.ply <= 0);
  const lineBack = (
    <button type="button" className="strip-return" title={tr("rv.withBackspace", { label: tr("rv.leaveLine") })} aria-label={tr("rv.leaveLine")} aria-keyshortcuts="Backspace" onClick={() => (lineLength !== null ? candidates.exitLine() : exploration.reset())}><X size={20} aria-hidden="true" /></button>
  );
  const previous = { disabled: backBlocked, onStep: () => step(-1), repeat: () => step(-1, true) };
  if (lineStrip && lineLength !== null) {
    return (
      <MoveStripBar
        label={tr("rv.variationMoves", { n: (candidates.selected ?? 0) + 1 })}
        items={lineStrip}
        previous={previous}
        next={{ disabled: candidates.ply >= lineLength, onStep: () => step(1), repeat: () => step(1, true), cue: cueNext }}
      />
    );
  }
  if (explorationStrip && !(guessMode && !guessValidated)) {
    return (
      <MoveStripBar
        label={tr("position.explorationMoves")}
        items={explorationStrip}
        leading={coachCloses ? undefined : lineBack}
        previous={previous}
        next={{ disabled: !(explorationPly !== null ? explorationPly < explorationReplayLength : exploration.canRedo), onStep: () => step(1), repeat: () => step(1, true) }}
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
          canNext={explorationPly !== null ? explorationPly < explorationReplayLength : lineLength !== null ? candidates.ply < lineLength : exploration.canRedo}
          cueNext={cueNext}
          returnLabel={tr("rv.backToGame")}
          onReturn={coachCloses ? undefined : () => (lineLength !== null ? candidates.exitLine() : exploration.reset())}
          counter={lineLength !== null ? `${candidates.ply}/${lineLength}` : undefined}
        />
        {guessMode && exploration.moves.length > 0 && !guessValidated && (
          <button type="button" className="secondary-button" title={tr("rv.showReportTitle")} onClick={onShowReport}>
            <FileText size={16} aria-hidden="true" />{tr("rv.showReport")}
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="review-live-controls" ref={controlsRef}>
      <button type="button" {...onPress(() => step(-1), { repeat: () => step(-1, true) })} disabled={index <= firstPly} aria-label={tr("position.prevMove")} aria-keyshortcuts="ArrowLeft" title={`${tr("position.prevMove")} (←)`}><ChevronLeft size={20} aria-hidden="true" /></button>
      <span className="review-move-label">{currentMove ? `${currentMove.moveNumber}${currentMove.color === "w" ? "." : "..."}${guessMasked ? "" : ` ${frenchSan(currentMove.san)}`}` : tr("rv.startPosition")}</span>
      {/* Mobile: scrolling move strip (the label above is only for desktop). In guessing mode, neither the move to find nor what follows. */}
      <MoveStrip
        label={tr("rv.gameMoves")}
        listRef={setMoveStrip}
        onScroll={onStripScroll}
        mouseOnly
        items={moves.slice(0, guessMasked ? index : moves.length).map((move) => {
          const selected = index === move.ply;
          const hidden = guessMasked && selected;
          return {
            ply: move.ply,
            number: move.color === "w" || move.ply === 1 ? `${move.moveNumber}.${move.color === "b" ? ".." : ""}` : undefined,
            label: hidden ? "?" : frenchSan(move.san),
            selected,
            badge: !hidden && <span className={`classification-dot badge ${shownClass(move)}`} title={classificationLabel(shownClass(move))} aria-hidden="true"><ClassificationIcon classification={shownClass(move)} /></span>,
            onSelect: () => onSelectPly(move.ply),
            onLongPress: onNote ? () => { onSelectPly(move.ply); onNote.open(move.ply); } : undefined,
            noted: onNote?.has(move.ply),
          };
        })}
      />
      <button type="button" {...onPress(() => step(1), { repeat: () => step(1, true) })} disabled={explorationPly !== null ? explorationPly >= explorationReplayLength : index >= moves.length} data-nav="next" aria-label={tr("position.nextMove")} aria-keyshortcuts="ArrowRight" title={`${tr("position.nextMove")} (→)`}><ChevronRight size={20} aria-hidden="true" /></button>
    </div>
  );
}
