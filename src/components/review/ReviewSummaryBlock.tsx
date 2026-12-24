import ReviewSummary from "./ReviewSummary";
import EvaluationChart from "./EvaluationChart";
import { FenThumbnail } from "../PositionCatalog";
import { useSettings } from "../../hooks/useSettings";
import { boardPiecesForTheme } from "../../lib/boardPieces";
import type { ReviewResult } from "../../lib/types";

/** Game summary with its evaluation curve: mobile home page and the Review's Summary tab. */
export default function ReviewSummaryBlock({
  result,
  index,
  whiteName,
  blackName,
  playerColor,
  stats,
  caption,
  onSelect,
  deferSelect,
  onAim,
}: {
  result: ReviewResult;
  index: number;
  whiteName: string;
  blackName: string;
  playerColor: "w" | "b";
  stats: { criticalCount: number; tacticalCount: number | null };
  caption: string;
  onSelect: (ply: number) => void;
  /** Mobile home page: dragging on the curve aims at a move, which opens only on release. */
  deferSelect?: boolean;
  /** End of a deferred drag: the aimed move becomes the current move, without leaving the Summary. */
  onAim?: (ply: number) => void;
}) {
  const settings = useSettings();
  const pieces = boardPiecesForTheme(settings.pieceTheme);
  /** Position after the aimed move (the starting position for half-move 0). */
  const preview = (ply: number) => {
    const fen = ply > 0 ? result.moves[ply - 1]?.fenAfter : result.moves[0]?.fenBefore;
    return fen ? <FenThumbnail fen={fen} pieces={pieces} flipped={playerColor === "b"} /> : null;
  };
  return (
    <ReviewSummary
      moves={result.moves}
      whiteName={whiteName}
      blackName={blackName}
      playerColor={playerColor}
      criticalCount={stats.criticalCount}
      depth={result.depth}
      tacticalCount={stats.tacticalCount}
      onSelectMove={onSelect}
      chart={(
        <figure className="review-intro-chart">
          <EvaluationChart scores={result.evaluationsWhitePov} index={index} moves={result.moves} onSelect={onSelect} deferSelect={deferSelect} onAim={onAim} renderPreview={deferSelect ? preview : undefined} />
          <figcaption>{caption}</figcaption>
        </figure>
      )}
    />
  );
}
