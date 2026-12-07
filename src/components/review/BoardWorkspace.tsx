import { useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { useScreenOnWhileVisible } from "../../hooks/useScreenOnWhileVisible";
import { useSettings } from "../../hooks/useSettings";
import { evaluationBarShare, formatEvaluation, formatEvaluationShort } from "../../lib/reviewFormat";
import { tr } from "../../i18n";

type BoardWorkspaceProps = {
  orientation: "white" | "black";
  /** Evaluation always from White's point of view (« + »: White is better), for the bar and the label; `masked` hides both. */
  evaluation?: number;
  /** The displayed score is that of a previous position: a new computation is in progress. */
  computing?: boolean;
  masked?: boolean;
  maskedLabel?: string;
  /** Player banners above and below the board; absent, nothing is shown. */
  top?: ReactNode;
  bottom?: ReactNode;
  /** Board content (chessboard + overlays), placed in `.review-live-board`. */
  board: ReactNode;
  /** Right-hand panel (`<aside>`). */
  inspector: ReactNode;
  panelLabel?: string;
  /** Gestures of Galahad's slot (mobile Review): the eval bar, when at the top, is part of the swipe area. */
  evalBarSwipe?: HTMLAttributes<HTMLDivElement>;
  /** No bar at all, whatever the setting (workshops where the engine's score teaches nothing, e.g. opening traps). */
  noEvalBar?: boolean;
};

/** Bar graduations, as on lichess: 7 ticks every eighth of the height (`at` = % from White's side), the middle one marks equality. */
const EVAL_TICKS = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ at: n * 12.5, mid: n === 4 }));

/** Eval bar + player banners + board + inspector: same component for the Review and the exercises. */
export default function BoardWorkspace({ orientation, evaluation, computing = false, masked = false, maskedLabel = tr("rv.evalMasked"), top, bottom, board, inspector, panelLabel = tr("rv.boardPanel"), evalBarSwipe, noEvalBar = false }: BoardWorkspaceProps) {
  const { evalBarPosition, showEvalBar: evalBarSetting } = useSettings();
  const showEvalBar = evalBarSetting && !noEvalBar;
  const rootRef = useRef<HTMLDivElement>(null);
  useScreenOnWhileVisible(rootRef);
  const share = masked ? 50 : evaluationBarShare(evaluation);
  return (
    <div className="review-live-workspace" data-eval-bar={evalBarPosition} data-no-eval-bar={evalBarSetting ? undefined : ""} ref={rootRef}>
      {/* Screen without a bar but setting on: its column stays reserved, so that changing tab moves neither the board nor the panel. */}
      {noEvalBar && evalBarSetting && <div className="review-eval-bar is-reserved" aria-hidden="true" />}
      {showEvalBar && <div className={`review-eval-bar ${orientation === "white" ? "" : "flipped"} ${computing ? "computing" : ""}`} aria-busy={computing || undefined} role="img" aria-label={masked ? maskedLabel : tr("rv.evalLabel", { value: formatEvaluation(evaluation) })} style={{ "--eval-share": `${share}%` } as CSSProperties} {...(evalBarPosition === "top" ? evalBarSwipe : {})}>
        <div className="review-eval-fill" />
        {!masked && (
          <div className="review-eval-ticks" aria-hidden="true">
            {EVAL_TICKS.map(({ at, mid }) => <i key={at} className={mid ? "mid" : undefined} style={{ "--tick": `${at}%` } as CSSProperties} />)}
          </div>
        )}
        {!masked && <span className={`review-eval-label ${(evaluation ?? 0) >= 0 ? "white-side" : "black-side"}`}>{formatEvaluationShort(evaluation).replace(/^[+-]/, "")}</span>}
      </div>}
      <section className="review-live-board-panel" aria-label={panelLabel}>
        {top && <div className="review-live-player">{top}</div>}
        <div className="review-live-board">{board}</div>
        {bottom && <div className="review-live-player bottom-player">{bottom}</div>}
      </section>
      {inspector}
    </div>
  );
}
